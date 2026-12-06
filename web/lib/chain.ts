import { createPublicClient, erc20Abi, getAbiItem, getAddress, http, isAddress, type Address } from "viem";
import { sepolia } from "viem/chains";
import { normalize } from "viem/ens";
import { epochAt, vaultAbi } from "@rollover/core";

/** The public RPC rejects `eth_getLogs` spans above 50,000 blocks; smaller chunks also keep each call fast. */
const LOG_CHUNK = 5_000n;
/** Without a configured deploy block, scan about one week of Sepolia blocks. */
const DEFAULT_LOOKBACK = 50_000n;

const client = createPublicClient({
  chain: sepolia,
  transport: http(process.env.NEXT_PUBLIC_RPC_URL || undefined),
  batch: { multicall: true },
});

const events = [
  getAbiItem({ abi: vaultAbi, name: "WindowOpened" }),
  getAbiItem({ abi: vaultAbi, name: "SaleSettled" }),
  getAbiItem({ abi: vaultAbi, name: "Compounded" }),
  getAbiItem({ abi: vaultAbi, name: "Deposit" }),
  getAbiItem({ abi: vaultAbi, name: "Withdraw" }),
] as const;

export const EXPLORER = "https://sepolia.etherscan.io";

/** Where the dashboard reads from: the vault address, its ENS name if any, and the gateway URL. */
export interface VaultTarget {
  readonly address: Address;
  readonly ensName: string | null;
  readonly gatewayUrl: string | null;
}

/** Values fixed at deployment, read once from the vault and its asset. */
export interface VaultInfo {
  readonly name: string;
  readonly symbol: string;
  readonly decimals: number;
  readonly asset: Address;
  readonly assetSymbol: string;
  readonly assetDecimals: number;
  readonly usdc: Address;
  readonly genesis: number;
  readonly epochLength: number;
}

/** Vault state at one block. `rate` is the CAP base units behind one whole `rCAP`. */
export interface VaultState {
  readonly epoch: number;
  readonly totalAssets: bigint;
  readonly totalSupply: bigint;
  readonly rate: bigint;
  readonly capacity: bigint;
  readonly window: {
    readonly opened: boolean;
    readonly capacity: bigint;
    readonly reserve: bigint;
    readonly sellable: bigint;
    readonly sold: bigint;
  };
  readonly policy: { readonly minReserveBps: number; readonly floorPerUnit: bigint };
}

export type VaultLog = Awaited<ReturnType<typeof getChunk>>[number];

export interface VaultSnapshot {
  readonly target: VaultTarget;
  readonly info: VaultInfo;
  readonly block: { readonly number: bigint; readonly timestamp: number };
  readonly state: VaultState;
  readonly logs: readonly VaultLog[];
}

/**
 * Resolves `NEXT_PUBLIC_VAULT` per design D13. An ENS name gives the address and the `url` text record. An address
 * is reverse-resolved first so its `url` record can still be found. `NEXT_PUBLIC_GATEWAY_URL` is the dev fallback,
 * used only when ENS has no `url`.
 */
export async function resolveVault(input: string): Promise<VaultTarget> {
  const value = input.trim();
  let address: Address | null;
  let ensName: string | null;
  if (isAddress(value)) {
    address = getAddress(value);
    ensName = await client.getEnsName({ address }).catch(() => null);
  } else {
    ensName = normalize(value);
    address = await client.getEnsAddress({ name: ensName });
    if (!address) throw new Error(`${value} has no address record on Sepolia`);
  }
  const url = ensName ? await client.getEnsText({ name: ensName, key: "url" }).catch(() => null) : null;
  const gatewayUrl = url || process.env.NEXT_PUBLIC_GATEWAY_URL || null;
  return { address, ensName, gatewayUrl: gatewayUrl?.replace(/\/+$/, "") ?? null };
}

/** Reverse ENS name of an address, cached for the session; `null` when none is set. */
export function lookupName(address: Address): Promise<string | null> {
  let name = nameCache.get(address);
  if (!name) {
    name = client.getEnsName({ address }).catch(() => null);
    nameCache.set(address, name);
  }
  return name;
}

const nameCache = new Map<Address, Promise<string | null>>();

async function readInfo(address: Address): Promise<VaultInfo> {
  const vault = { address, abi: vaultAbi } as const;
  const [name, symbol, decimals, asset, usdc, genesis, epochLength] = await Promise.all([
    client.readContract({ ...vault, functionName: "name" }),
    client.readContract({ ...vault, functionName: "symbol" }),
    client.readContract({ ...vault, functionName: "decimals" }),
    client.readContract({ ...vault, functionName: "asset" }),
    client.readContract({ ...vault, functionName: "usdc" }),
    client.readContract({ ...vault, functionName: "genesis" }),
    client.readContract({ ...vault, functionName: "epochLength" }),
  ]);
  const [assetSymbol, assetDecimals] = await Promise.all([
    client.readContract({ address: asset, abi: erc20Abi, functionName: "symbol" }),
    client.readContract({ address: asset, abi: erc20Abi, functionName: "decimals" }),
  ]);
  return {
    name,
    symbol,
    decimals,
    asset,
    assetSymbol,
    assetDecimals,
    usdc,
    genesis: Number(genesis),
    epochLength: Number(epochLength),
  };
}

/** Reads every value at one block, and takes the epoch from that block's time the way `currentEpoch` does. */
async function readState(address: Address, info: VaultInfo, blockNumber: bigint, timestamp: number): Promise<VaultState> {
  const epoch = epochAt({ genesis: info.genesis, length: info.epochLength }, timestamp);
  const vault = { address, abi: vaultAbi, blockNumber } as const;
  const [totalAssets, totalSupply, rate, capacity, window, policy] = await Promise.all([
    client.readContract({ ...vault, functionName: "totalAssets" }),
    client.readContract({ ...vault, functionName: "totalSupply" }),
    client.readContract({ ...vault, functionName: "convertToAssets", args: [10n ** BigInt(info.decimals)] }),
    client.readContract({ ...vault, functionName: "capacity" }),
    client.readContract({ ...vault, functionName: "windowOf", args: [BigInt(Math.max(0, epoch))] }),
    client.readContract({ ...vault, functionName: "policyAt", args: [BigInt(Math.max(0, epoch))] }),
  ]);
  return { epoch, totalAssets, totalSupply, rate, capacity, window, policy };
}

function getChunk(address: Address, fromBlock: bigint, toBlock: bigint) {
  return client.getLogs({ address, events, fromBlock, toBlock, strict: true });
}

async function fetchLogs(address: Address, from: bigint, to: bigint): Promise<VaultLog[]> {
  let logs: VaultLog[] = [];
  for (let start = from; start <= to; start += LOG_CHUNK) {
    const end = start + LOG_CHUNK - 1n < to ? start + LOG_CHUNK - 1n : to;
    logs = logs.concat(await getChunk(address, start, end));
  }
  return logs;
}

/**
 * Returns a reader that resolves the vault once, then on every call reads the newest block and appends only the
 * logs since the last call. Logs and state come from the same block, so the rate history walks back from it.
 * Calls made while a read is running share that read, so no block range is scanned twice. A load-balanced RPC
 * can answer with a block older than the last one scanned; the reader then returns the last snapshot unchanged.
 */
export function createVaultReader(input: string) {
  let target: VaultTarget | undefined;
  let info: VaultInfo | undefined;
  let last: VaultSnapshot | undefined;
  let logs: VaultLog[] = [];
  let pending: Promise<VaultSnapshot> | undefined;
  const deployBlock = BigInt(process.env.NEXT_PUBLIC_VAULT_DEPLOY_BLOCK || 0);

  async function load(): Promise<VaultSnapshot> {
    target ??= await resolveVault(input);
    info ??= await readInfo(target.address);
    const block = await client.getBlock();
    if (last && block.number <= last.block.number) return last;
    const from = last ? last.block.number + 1n : deployBlock || block.number - DEFAULT_LOOKBACK;
    const [state, fresh] = await Promise.all([
      readState(target.address, info, block.number, Number(block.timestamp)),
      fetchLogs(target.address, from, block.number),
    ]);
    logs = logs.concat(fresh);
    last = { target, info, block: { number: block.number, timestamp: Number(block.timestamp) }, state, logs };
    return last;
  }

  return function read(): Promise<VaultSnapshot> {
    pending ??= load().finally(() => {
      pending = undefined;
    });
    return pending;
  };
}
