import { randomBytes } from "node:crypto";
import { vaultAbi } from "@rollover/core";
import {
  createPublicClient,
  createWalletClient,
  encodeAbiParameters,
  encodeFunctionData,
  erc20Abi,
  formatEther,
  formatUnits,
  http,
  isAddress,
  keccak256,
  parseAbi,
  stringToHex,
  toHex,
  zeroAddress,
  zeroHash,
  type Account,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { normalize, packetToBytes } from "viem/ens";
import { buyerAccount, flag } from "./context.ts";

/** ENSv2 on Sepolia (docs.ens.domains/learn/deployments, "Sepolia (ENSv2)"); primary names still use the v1 reverse registrar. */
export const ENS = {
  registry: "0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4",
  registrar: "0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3",
  factory: "0xda70306c98e97ece36f997a21368e53298572991",
  resolverImpl: "0x115eb53f0c60696633855f90b138178fb40b2b2c",
  reverseRegistrar: "0xA0a1AbcDAe1a2a4A2EF8e9113Ff0e02DD81DC0C6",
} as const satisfies Record<string, Address>;

/** The vault's text records (design D11, then ENSIP-26 agent records), in display order. */
export const TEXT_KEYS = ["url", "rollover.lstoken", "rollover.source", "rollover.epoch", "rollover.floor", "agent-context", "agent-endpoint[x402]"] as const;

/** Records the LiveResolver computes on the vault name at the resolving block time. */
const LIVE_KEYS = ["rollover.price", "rollover.sellable", "rollover.rate"] as const;

/** Records the LiveResolver computes on `<epoch>.<vault-name>`, the epoch's receipt. */
const RECEIPT_KEYS = ["rollover.price", "rollover.capacity", "rollover.reserve", "rollover.sellable", "rollover.sold", "rollover.floor", "rollover.opened"] as const;

/** What `rollover.source` says when `--source` is not given: the capacity behind the vault. */
const DEFAULT_SOURCE = "mock CAP provider: Groq qwen/qwen3.8-27b via the Rollover gateway (OpenAI-compatible)";

/** Every resolver role and its admin role, as in the ENSv2 Verifiable Factory guide. */
const ALL_ROLES = 0x1111111111111111111111111111111111111111111111111111111111111111n;

const registryAbi = parseAbi([
  "function findOwner(string label) view returns (address)",
  "function findTokenId(string label) view returns (uint256)",
  "function getResolver(string label) view returns (address)",
  "function setResolver(uint256 anyId, address resolver)",
]);

const registrarAbi = parseAbi([
  "function isAvailable(string label) view returns (bool)",
  "function MIN_REGISTER_DURATION() view returns (uint64)",
  "function MIN_COMMITMENT_AGE() view returns (uint64)",
  "function getRegisterPrice(string label, uint64 duration, address paymentToken) view returns (uint256 base, uint256 premium)",
  "function makeCommitment(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, bytes32 referrer) pure returns (bytes32)",
  "function commit(bytes32 commitment)",
  "function commitmentAt(bytes32 commitment) view returns (uint64)",
  "function register(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, address paymentToken, bytes32 referrer) returns (uint256)",
]);

const factoryAbi = parseAbi([
  "function deployProxy(address implementation, uint256 salt, bytes data) returns (address)",
  "function predictProxyAddress(address deployer, uint256 salt) view returns (address)",
]);

const resolverAbi = parseAbi([
  "function initialize((address account, uint256 roleBitmap)[] grants, bytes[] calls)",
  "function multicall(bytes[] calls) returns (bytes[])",
  "function setAddress(bytes name, uint256 coinType, bytes addressBytes)",
  "function setText(bytes name, string key, string value)",
]);

const reverseAbi = parseAbi([
  "function defaultResolver() view returns (address)",
  "function setName(string name) returns (bytes32)",
  "function setNameForAddr(address addr, address owner, address resolver, string name) returns (bytes32)",
]);

/** One name's wanted records: an ETH address and optional text records. */
export interface NameRecords {
  readonly name: string;
  readonly address: Address;
  readonly texts?: Readonly<Record<string, string>>;
}

/** Encodes the PermissionedResolver setters for `records`; ENSv2 setters take the DNS-encoded name, not a namehash. */
export function setterCalls(records: readonly NameRecords[]): Hex[] {
  return records.flatMap(({ name, address, texts }) => {
    const dns = toHex(packetToBytes(name));
    return [
      encodeFunctionData({ abi: resolverAbi, functionName: "setAddress", args: [dns, 60n, address] }),
      ...Object.entries(texts ?? {}).map(([key, value]) =>
        encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dns, key, value] }),
      ),
    ];
  });
}

/**
 * ENSIP-26 `agent-context` of the vault name, the market's entry point: what Rollover sells, how an agent buys, and
 * which records to read. ENSIP-26 allows any format; this is Markdown, kept short since every byte is stored on chain.
 */
function agentContext(name: string, epochLength: bigint): string {
  return [
    "# Rollover",
    `Spare AI capacity (OpenAI-compatible chat completions), sold per ${epochLength} s epoch from an ERC-4626 vault. The price per unit falls during each epoch.`,
    "Buy: POST to agent-endpoint[x402]. HTTP 402 returns a quote; sign an EIP-3009 USDC ReceiveWithAuthorization for it, send it base64 in the x-payment header, and retry.",
    `Verify: rollover.price of ${name} is the live price; rollover.price of <epoch>.${name} is that epoch's price. Do not pay a quote above it.`,
    "Also: rollover.sellable (units left), rollover.floor (next epoch's floor), rollover.rate (CAP per rCAP), rollover.lstoken, rollover.source, url (gateway).",
  ].join("\n");
}

/**
 * The vault name's records (design D11): floor and epoch come from the vault, so they always match the chain. The
 * ENSIP-26 endpoint uses the protocol value `x402` (ENSIP-26 allows values beyond mcp/a2a/web): the gateway's paid
 * chat completions URL, which answers HTTP 402 with a quote.
 */
export function vaultRecords(name: string, vault: Address, url: string, source: string, epochLength: bigint, floor: bigint): NameRecords {
  return {
    name,
    address: vault,
    texts: {
      url,
      "rollover.lstoken": vault,
      "rollover.source": source,
      "rollover.epoch": epochLength.toString(),
      "rollover.floor": floor.toString(),
      "agent-context": agentContext(name, epochLength),
      "agent-endpoint[x402]": `${url}/v1/chat/completions`,
    },
  };
}

/** The `.eth` registry label of a parent name: `rollover.eth` -> `rollover`. */
export function ethLabel(name: string): string {
  const match = /^([^.]+)\.eth$/.exec(name);
  if (!match) throw new Error(`${name} is not a <label>.eth name`);
  return match[1]!;
}

/** The parent of `vault.<parent>.eth`, so agent and buyer names sit next to the vault name. */
export function parentOf(name: string): string {
  const dot = name.indexOf(".");
  if (dot === -1) throw new Error(`${name} has no parent name`);
  return name.slice(dot + 1);
}

function env(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

function textFlag(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

function publicClient(): PublicClient {
  const rpcUrl = env("RPC_URL");
  if (!rpcUrl) throw new Error("RPC_URL is required (see sim/.env.example)");
  return createPublicClient({ chain: sepolia, transport: http(rpcUrl) }) as PublicClient;
}

/**
 * The account behind `keyEnv`. Without the key, `--impersonate` sends unsigned transactions as `address`, which only
 * a local anvil fork accepts (`anvil_impersonateAccount`); a real RPC rejects them, so the flag is rehearsal-only.
 */
function signer(client: PublicClient, keyEnv: string, address: Address): WalletClient | undefined {
  const key = env(keyEnv);
  const account: Account | Address | undefined = key
    ? privateKeyToAccount(key as Hex)
    : process.argv.includes("--impersonate")
      ? address
      : undefined;
  if (!account) return undefined;
  return createWalletClient({ account, chain: sepolia, transport: http(client.transport.url as string) });
}

function adminSigner(client: PublicClient, owner: Address): WalletClient {
  const wallet = signer(client, "ADMIN_PRIVATE_KEY", owner);
  if (!wallet) throw new Error("ADMIN_PRIVATE_KEY is required for this command (see sim/.env.example)");
  if (wallet.account!.address.toLowerCase() !== owner.toLowerCase()) {
    console.log(`warning: admin ${wallet.account!.address} is not the vault owner ${owner}; the vault primary name will fail`);
  }
  return wallet;
}

/** Sends one call and waits for it, so later reads see its effect; a revert stops the command. */
async function send(client: PublicClient, wallet: WalletClient, what: string, to: Address, data: Hex, value = 0n): Promise<void> {
  const hash = await wallet.sendTransaction({ account: wallet.account!, chain: sepolia, to, data, value });
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${what} reverted: ${hash}`);
  console.log(`  ${what}: ${hash} (gas ${receipt.gasUsed})`);
}

/** `VAULT` as an address plus its ENS name: the name comes from `VAULT` itself or from the vault's primary name. */
async function vaultRef(client: PublicClient): Promise<{ vault: Address; name?: string }> {
  const ref = env("VAULT");
  if (!ref) throw new Error("VAULT is required (see sim/.env.example)");
  if (isAddress(ref)) return { vault: ref, name: (await client.getEnsName({ address: ref }).catch(() => null)) ?? undefined };
  const name = normalize(ref);
  const vault = await client.getEnsAddress({ name });
  if (!vault) throw new Error(`VAULT ${name} does not resolve to an address`);
  return { vault, name };
}

/** The vault facts the records publish, with the floor of the next epoch so a scheduled change shows before it starts. */
async function vaultState(client: PublicClient, vault: Address) {
  const contract = { address: vault, abi: vaultAbi } as const;
  const [owner, agent, usdc, epochLength, epoch] = await Promise.all([
    client.readContract({ ...contract, functionName: "owner" }),
    client.readContract({ ...contract, functionName: "agent" }),
    client.readContract({ ...contract, functionName: "usdc" }),
    client.readContract({ ...contract, functionName: "epochLength" }),
    client.readContract({ ...contract, functionName: "currentEpoch" }),
  ]);
  const policy = await client.readContract({ ...contract, functionName: "policyAt", args: [epoch + 1n] });
  return { owner, agent, usdc, epochLength: BigInt(epochLength), floor: policy.floorPerUnit };
}

/** Reads each record through the Universal Resolver and keeps only the setters whose value differs. */
async function staleCalls(client: PublicClient, records: readonly NameRecords[]): Promise<Hex[]> {
  const calls: Hex[] = [];
  for (const record of records) {
    const address = await client.getEnsAddress({ name: record.name }).catch(() => null);
    const texts: Record<string, string> = {};
    for (const [key, value] of Object.entries(record.texts ?? {})) {
      if ((await client.getEnsText({ name: record.name, key }).catch(() => null)) !== value) texts[key] = value;
    }
    const recordCalls = setterCalls([{ ...record, texts }]);
    calls.push(...(address?.toLowerCase() === record.address.toLowerCase() ? recordCalls.slice(1) : recordCalls));
  }
  return calls;
}

/** The admin's PermissionedResolver: one per admin, at a fixed address from the Verifiable Factory (salt as in the ENS guide). */
async function resolverAddress(client: PublicClient, admin: Address): Promise<{ salt: bigint; resolver: Address }> {
  const salt = BigInt(
    keccak256(
      encodeAbiParameters([{ type: "bytes32" }, { type: "address" }, { type: "uint256" }], [keccak256(stringToHex("OwnedResolver")), admin, 0n]),
    ),
  );
  const resolver = await client.readContract({ address: ENS.factory, abi: factoryAbi, functionName: "predictProxyAddress", args: [admin, salt] });
  return { salt, resolver };
}

/** Commits, waits out MIN_COMMITMENT_AGE on chain time, then registers `<label>.eth` to the admin for the minimum duration, paid in USDC. */
async function registerParent(client: PublicClient, wallet: WalletClient, label: string, resolver: Address, usdc: Address): Promise<void> {
  const admin = wallet.account!.address;
  const registrar = { address: ENS.registrar, abi: registrarAbi } as const;
  if (!(await client.readContract({ ...registrar, functionName: "isAvailable", args: [label] }))) {
    throw new Error(`${label}.eth is taken; pick another --label`);
  }
  const duration = await client.readContract({ ...registrar, functionName: "MIN_REGISTER_DURATION" });
  const [base, premium] = await client.readContract({ ...registrar, functionName: "getRegisterPrice", args: [label, duration, usdc] });
  const price = base + premium;
  console.log(`registering ${label}.eth for ${Number(duration) / 86_400} days: ${formatUnits(price, 6)} USDC`);
  const allowance = await client.readContract({ address: usdc, abi: erc20Abi, functionName: "allowance", args: [admin, ENS.registrar] });
  if (allowance < price) {
    await send(client, wallet, "approve USDC", usdc, encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [ENS.registrar, price] }));
  }
  const secret = toHex(randomBytes(32));
  const commitment = await client.readContract({
    ...registrar,
    functionName: "makeCommitment",
    args: [label, admin, secret, zeroAddress, resolver, duration, zeroHash],
  });
  await send(client, wallet, "commit", ENS.registrar, encodeFunctionData({ abi: registrarAbi, functionName: "commit", args: [commitment] }));
  const ready =
    (await client.readContract({ ...registrar, functionName: "commitmentAt", args: [commitment] })) +
    (await client.readContract({ ...registrar, functionName: "MIN_COMMITMENT_AGE" }));
  console.log(`  waiting until block time ${ready} (commitment age)`);
  while ((await client.getBlock()).timestamp <= ready) await new Promise((resolve) => setTimeout(resolve, 5_000));
  await send(
    client,
    wallet,
    "register",
    ENS.registrar,
    encodeFunctionData({
      abi: registrarAbi,
      functionName: "register",
      args: [label, admin, secret, zeroAddress, resolver, duration, usdc, zeroHash],
    }),
  );
}

/**
 * `ens-setup` (tasks 9.1, 9.2): registers `<label>.eth` if the admin does not own it, points it at the admin's
 * PermissionedResolver, and writes the vault, agent and buyer subnames there. Subnames are resolver records under
 * the parent (ENSIP-10 wildcard), so no subregistry or per-name token is needed. Re-running only sends what differs.
 */
async function ensSetup(client: PublicClient): Promise<void> {
  const label = textFlag("label");
  if (!label) throw new Error("--label <parent> is required");
  const parent = normalize(`${label}.eth`);
  const { vault } = await vaultRef(client);
  const state = await vaultState(client, vault);
  const wallet = adminSigner(client, state.owner);
  const admin = wallet.account!.address;
  const vaultName = `vault.${parent}`;
  const url = (textFlag("url") ?? (await client.getEnsText({ name: vaultName, key: "url" }).catch(() => null)) ?? env("GATEWAY_URL") ?? "").replace(/\/$/, "");
  if (!url) throw new Error("--url <gateway> is required on the first run (or set GATEWAY_URL)");
  const mnemonic = env("SIM_MNEMONIC");
  const buyers = flag("buyers", 2);
  if (buyers && !mnemonic) throw new Error("SIM_MNEMONIC is required to name buyers (or pass --buyers 0)");
  const records: NameRecords[] = [
    vaultRecords(vaultName, vault, url, textFlag("source") ?? DEFAULT_SOURCE, state.epochLength, state.floor),
    { name: `agent.${parent}`, address: state.agent },
    ...Array.from({ length: buyers }, (_, i) => ({ name: `buyer${i}.${parent}`, address: buyerAccount(mnemonic!, i).address })),
  ];

  const { salt, resolver } = await resolverAddress(client, admin);
  console.log(`resolver ${resolver} (PermissionedResolver of ${admin})`);
  const fresh = !(await client.getCode({ address: resolver }));
  if (fresh) {
    const init = encodeFunctionData({ abi: resolverAbi, functionName: "initialize", args: [[{ account: admin, roleBitmap: ALL_ROLES }], setterCalls(records)] });
    await send(client, wallet, "deploy resolver with records", ENS.factory, encodeFunctionData({ abi: factoryAbi, functionName: "deployProxy", args: [ENS.resolverImpl, salt, init] }));
  }

  const owner = await client.readContract({ address: ENS.registry, abi: registryAbi, functionName: "findOwner", args: [label] });
  if (owner === zeroAddress) await registerParent(client, wallet, label, resolver, state.usdc);
  else if (owner.toLowerCase() !== admin.toLowerCase()) throw new Error(`${parent} is owned by ${owner}, not the admin ${admin}`);
  else if ((await client.readContract({ address: ENS.registry, abi: registryAbi, functionName: "getResolver", args: [label] })).toLowerCase() !== resolver.toLowerCase()) {
    const tokenId = await client.readContract({ address: ENS.registry, abi: registryAbi, functionName: "findTokenId", args: [label] });
    await send(client, wallet, "set parent resolver", ENS.registry, encodeFunctionData({ abi: registryAbi, functionName: "setResolver", args: [tokenId, resolver] }));
  } else console.log(`${parent} already owned by the admin`);

  const calls = fresh ? [] : await staleCalls(client, records);
  if (calls.length) await send(client, wallet, `write ${calls.length} changed record(s)`, resolver, encodeFunctionData({ abi: resolverAbi, functionName: "multicall", args: [calls] }));
  else console.log("records up to date");
  for (const record of records) console.log(`  ${record.name} -> ${record.address}`);
}

/**
 * `ens-sync` (task 9.3): rewrites the vault name's `vaultRecords` that differ: floor and epoch from the next epoch's
 * on-chain policy, and the ENSIP-26 records; `url` and `rollover.source` keep their current values. Writes go to the
 * admin's PermissionedResolver, which still holds the records after `ens-live` points the parent at the LiveResolver.
 */
async function ensSync(client: PublicClient): Promise<void> {
  const { vault, name } = await vaultRef(client);
  if (!name) throw new Error("VAULT has no ENS name; run ens-setup first");
  const state = await vaultState(client, vault);
  const wallet = adminSigner(client, state.owner);
  const url = await client.getEnsText({ name, key: "url" }).catch(() => null);
  if (!url) throw new Error(`${name} has no url record; run ens-setup first`);
  const source = (await client.getEnsText({ name, key: "rollover.source" }).catch(() => null)) ?? DEFAULT_SOURCE;
  const calls = await staleCalls(client, [vaultRecords(name, vault, url, source, state.epochLength, state.floor)]);
  if (!calls.length) return console.log(`${name}: records already match the vault (floor ${state.floor}, epoch ${state.epochLength})`);
  const { resolver } = await resolverAddress(client, wallet.account!.address);
  await send(client, wallet, `sync ${calls.length} record(s), floor ${state.floor}, epoch ${state.epochLength}`, resolver, encodeFunctionData({ abi: resolverAbi, functionName: "multicall", args: [calls] }));
}

/**
 * `ens-live --resolver <address>`: the admin points the parent name (`rollover.eth`) at the LiveResolver, which
 * computes the price records from the vault and forwards every other record to the admin's PermissionedResolver.
 */
async function ensLive(client: PublicClient): Promise<void> {
  const resolver = textFlag("resolver");
  if (!resolver || !isAddress(resolver)) throw new Error("--resolver <address> is required");
  const { vault, name } = await vaultRef(client);
  if (!name) throw new Error("VAULT has no ENS name; run ens-setup first");
  const parent = parentOf(name);
  const label = ethLabel(parent);
  const registry = { address: ENS.registry, abi: registryAbi } as const;
  const previous = await client.readContract({ ...registry, functionName: "getResolver", args: [label] });
  console.log(`${parent} previous resolver ${previous}`);
  if (previous.toLowerCase() === resolver.toLowerCase()) return console.log(`${parent} already resolves through ${resolver}`);
  const wallet = adminSigner(client, (await vaultState(client, vault)).owner);
  const tokenId = await client.readContract({ ...registry, functionName: "findTokenId", args: [label] });
  await send(client, wallet, "set parent resolver", ENS.registry, encodeFunctionData({ abi: registryAbi, functionName: "setResolver", args: [tokenId, resolver] }));
  console.log(`${parent} new resolver ${await client.readContract({ ...registry, functionName: "getResolver", args: [label] })}`);
}

/**
 * `ens-primary` (task 9.2): primary names for the buyers, the vault and the agent. Buyers hold no ETH, so the admin
 * first sends each one exactly the gas its `setName` needs at current fees, and prints the amount.
 */
async function ensPrimary(client: PublicClient): Promise<void> {
  const { vault, name: vaultName } = await vaultRef(client);
  if (!vaultName) throw new Error("VAULT has no ENS name; run ens-setup first");
  const parent = parentOf(vaultName);
  const state = await vaultState(client, vault);
  const admin = adminSigner(client, state.owner);
  const mnemonic = env("SIM_MNEMONIC");
  const buyers = flag("buyers", 2);
  if (buyers && !mnemonic) throw new Error("SIM_MNEMONIC is required to name buyers (or pass --buyers 0)");
  const { maxFeePerGas, maxPriorityFeePerGas } = await client.estimateFeesPerGas();

  const named = async (address: Address, name: string) => {
    const current = await client.getEnsName({ address }).catch(() => null);
    if (current === name) console.log(`${name} is already the primary name of ${address}`);
    return current === name;
  };

  for (let i = 0; i < buyers; i++) {
    const account = buyerAccount(mnemonic!, i);
    const name = `buyer${i}.${parent}`;
    if (await named(account.address, name)) continue;
    const data = encodeFunctionData({ abi: reverseAbi, functionName: "setName", args: [name] });
    const gas = ((await client.estimateGas({ account: account.address, to: ENS.reverseRegistrar, data })) * 12n) / 10n;
    const need = gas * maxFeePerGas;
    const balance = await client.getBalance({ address: account.address });
    console.log(`${name}: setName needs ${formatEther(need)} ETH, buyer has ${formatEther(balance)}`);
    if (balance < need) await send(client, admin, `fund ${name} ${formatEther(need - balance)} ETH`, account.address, "0x", need - balance);
    const wallet = createWalletClient({ account, chain: sepolia, transport: http(client.transport.url as string) });
    const hash = await wallet.sendTransaction({ to: ENS.reverseRegistrar, data, gas, maxFeePerGas, maxPriorityFeePerGas });
    const receipt = await client.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error(`primary ${name} reverted: ${hash}`);
    console.log(`  primary ${name}: ${hash}`);
  }

  if (!(await named(vault, vaultName))) {
    const resolver = await client.readContract({ address: ENS.reverseRegistrar, abi: reverseAbi, functionName: "defaultResolver" });
    await send(client, admin, `primary ${vaultName} (as the vault's Ownable owner)`, ENS.reverseRegistrar, encodeFunctionData({ abi: reverseAbi, functionName: "setNameForAddr", args: [vault, admin.account!.address, resolver, vaultName] }));
  }

  const agentName = `agent.${parent}`;
  if (await named(state.agent, agentName)) return;
  const agent = signer(client, "AGENT_PRIVATE_KEY", state.agent);
  if (!agent) return console.log(`${agentName}: skipped, set AGENT_PRIVATE_KEY to give the agent ${state.agent} its primary name`);
  if (agent.account!.address.toLowerCase() !== state.agent.toLowerCase()) throw new Error(`AGENT_PRIVATE_KEY is not the vault agent ${state.agent}`);
  await send(client, agent, `primary ${agentName}`, ENS.reverseRegistrar, encodeFunctionData({ abi: reverseAbi, functionName: "setName", args: [agentName] }));
}

/**
 * `ens-check <vault-name>` (task 9.2): read-only; everything a buyer needs, from the name alone. Live records and the
 * current epoch's receipt are printed but not required, since they stay empty until the LiveResolver serves them.
 */
async function ensCheck(client: PublicClient): Promise<void> {
  const input = process.argv[3];
  if (!input || input.startsWith("--")) throw new Error("usage: ens-check <vault-name>");
  const name = normalize(input);
  const address = await client.getEnsAddress({ name });
  const line = (label: string, value: string | null | undefined) => console.log(`  ${label.padEnd(20)} ${value ?? "(none)"}`);
  const live = (ensName: string, key: string) => client.getEnsText({ name: ensName, key }).catch(() => null);
  console.log(`${name}`);
  line("address", address);
  for (const key of TEXT_KEYS) line(key, await client.getEnsText({ name, key }));
  line("primary name", address ? await client.getEnsName({ address }) : "-");
  for (const key of LIVE_KEYS) line(key, await live(name, key));
  if (address) {
    const receipt = `${await client.readContract({ address, abi: vaultAbi, functionName: "currentEpoch" })}.${name}`;
    console.log(`${receipt} (current epoch receipt)`);
    line("address", await client.getEnsAddress({ name: receipt }).catch(() => null));
    for (const key of RECEIPT_KEYS) line(key, await live(receipt, key));
  }
  if (!address || (await Promise.all(TEXT_KEYS.map((key) => client.getEnsText({ name, key })))).some((value) => !value)) process.exitCode = 1;
}

const COMMANDS = { "ens-setup": ensSetup, "ens-sync": ensSync, "ens-primary": ensPrimary, "ens-check": ensCheck, "ens-live": ensLive } as const;

/** Runs an `ens-*` command; returns false when `command` is not one, so the caller can handle it. */
export async function runEns(command: string): Promise<boolean> {
  const run = COMMANDS[command as keyof typeof COMMANDS];
  if (!run) return false;
  await run(publicClient());
  return true;
}
