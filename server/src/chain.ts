import {
  createPublicClient,
  createWalletClient,
  http,
  parseAbiItem,
  type Address,
  type Hash,
  type PublicClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { normalize } from "viem/ens";
import { epochAt, tokenAbi, vaultAbi, type EpochClock } from "@rollover/core";
import type { Config } from "./config.ts";

/** A sell window as the vault stores it, in plain numbers for the domain rules. */
export interface WindowState {
  readonly opened: boolean;
  readonly capacity: number;
  readonly reserve: number;
  readonly sellable: number;
  readonly sold: number;
  readonly floor: number;
}

/** The sale struct of `RolloverVault.settleSales`. */
export interface SaleArgs {
  readonly epoch: bigint;
  readonly buyer: Address;
  readonly units: bigint;
  readonly amount: bigint;
  readonly validAfter: bigint;
  readonly validBefore: bigint;
  readonly nonce: Hash;
  readonly v: number;
  readonly r: Hash;
  readonly s: Hash;
}

/** Outcome of an agent transaction that was mined. */
export interface Mined {
  readonly hash: Hash;
  readonly reverted: boolean;
}

/** Reads of the vault and its tokens that the gateway, provider and planner depend on. */
export interface VaultReader {
  readonly vault: Address;
  readonly usdc: Address;
  readonly cap: Address;
  readonly clock: EpochClock;
  now(): number;
  window(epoch: number): Promise<WindowState>;
  capacity(): Promise<number>;
  capUnits(holder: Address): Promise<number>;
  shares(owner: Address): Promise<bigint>;
  totalShares(): Promise<bigint>;
  usdcBalance(account: Address): Promise<bigint>;
  authorizationUsed(from: Address, nonce: Hash): Promise<boolean>;
  minReserveBps(epoch: number): Promise<number>;
  floor(epoch: number): Promise<number>;
}

const DEPOSIT_EVENT = parseAbiItem(
  "event Deposit(address indexed sender, address indexed owner, uint256 assets, uint256 shares)",
);
const LOG_CHUNK = 1_000n;
const OWNER_LOOKBACK = 4_500n;

/**
 * viem adapter for the vault on Sepolia. Every agent transaction goes through one promise chain, so the planner
 * and the settler never race for the same nonce.
 */
export class Chain implements VaultReader {
  readonly public: PublicClient;
  readonly vault: Address;
  readonly usdc: Address;
  readonly cap: Address;
  readonly clock: EpochClock;
  readonly agent: Address;
  private readonly unitsPerToken: bigint;
  private readonly capUnit: bigint;
  private readonly wallet;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly knownOwners = new Set<Address>();
  private scannedTo = 0n;

  private constructor(fields: {
    publicClient: PublicClient;
    wallet: ReturnType<typeof createAgentWallet>;
    vault: Address;
    usdc: Address;
    cap: Address;
    clock: EpochClock;
    unitsPerToken: bigint;
    capUnit: bigint;
  }) {
    this.public = fields.publicClient;
    this.wallet = fields.wallet;
    this.agent = fields.wallet.account.address;
    this.vault = fields.vault;
    this.usdc = fields.usdc;
    this.cap = fields.cap;
    this.clock = fields.clock;
    this.unitsPerToken = fields.unitsPerToken;
    this.capUnit = fields.capUnit;
  }

  /** Resolves the vault (ENS name or address) and reads every constant the server needs from it. */
  static async connect(config: Config): Promise<Chain> {
    const publicClient = createPublicClient({ chain: sepolia, transport: http(config.rpcUrl) }) as PublicClient;
    const vault =
      config.vault.kind === "address"
        ? config.vault.address
        : await publicClient.getEnsAddress({ name: normalize(config.vault.name) });
    if (!vault) throw new Error(`VAULT ${JSON.stringify(config.vault)} does not resolve to an address`);
    const read = <T>(functionName: string) =>
      publicClient.readContract({ address: vault, abi: vaultAbi, functionName } as never) as Promise<T>;
    const [usdc, cap, genesis, length, unitsPerToken] = await Promise.all([
      read<Address>("usdc"),
      read<Address>("asset"),
      read<bigint>("genesis"),
      read<bigint>("epochLength"),
      read<bigint>("unitsPerToken"),
    ]);
    const capDecimals = await publicClient.readContract({
      address: cap,
      abi: [{ type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] }],
      functionName: "decimals",
    });
    return new Chain({
      publicClient,
      wallet: createAgentWallet(config),
      vault,
      usdc,
      cap,
      clock: { genesis: Number(genesis), length: Number(length) },
      unitsPerToken,
      capUnit: 10n ** BigInt(capDecimals),
    });
  }

  now(): number {
    return Math.floor(Date.now() / 1000);
  }

  /** The vault's epoch at the latest block, which can trail the wall clock by one block. */
  async chainEpoch(): Promise<number> {
    const block = await this.public.getBlock();
    return epochAt(this.clock, Number(block.timestamp));
  }

  async window(epoch: number): Promise<WindowState> {
    const window = (await this.public.readContract({
      address: this.vault,
      abi: vaultAbi,
      functionName: "windowOf",
      args: [BigInt(epoch)],
    })) as {
      capacity: bigint;
      reserve: bigint;
      sellable: bigint;
      sold: bigint;
      policy: { floorPerUnit: bigint };
      opened: boolean;
    };
    return {
      opened: window.opened,
      capacity: Number(window.capacity),
      reserve: Number(window.reserve),
      sellable: Number(window.sellable),
      sold: Number(window.sold),
      floor: Number(window.policy.floorPerUnit),
    };
  }

  async capacity(): Promise<number> {
    return Number(await this.public.readContract({ address: this.vault, abi: vaultAbi, functionName: "capacity" }));
  }

  /** The vault admin (`owner()`), who sets the policy and may trigger the scripted rejections. */
  async admin(): Promise<Address> {
    return this.public.readContract({ address: this.vault, abi: vaultAbi, functionName: "owner" });
  }

  /** Units per epoch that `holder`'s CAP balance grants, by the same formula as `RolloverVault.capacity`. */
  async capUnits(holder: Address): Promise<number> {
    const balance = await this.public.readContract({
      address: this.cap,
      abi: tokenAbi,
      functionName: "balanceOf",
      args: [holder],
    });
    return Number((balance * this.unitsPerToken) / this.capUnit);
  }

  async shares(owner: Address): Promise<bigint> {
    return this.public.readContract({ address: this.vault, abi: vaultAbi, functionName: "balanceOf", args: [owner] });
  }

  async totalShares(): Promise<bigint> {
    return this.public.readContract({ address: this.vault, abi: vaultAbi, functionName: "totalSupply" });
  }

  async usdcBalance(account: Address): Promise<bigint> {
    return this.public.readContract({ address: this.usdc, abi: tokenAbi, functionName: "balanceOf", args: [account] });
  }

  async authorizationUsed(from: Address, nonce: Hash): Promise<boolean> {
    return this.public.readContract({
      address: this.usdc,
      abi: tokenAbi,
      functionName: "authorizationState",
      args: [from, nonce],
    });
  }

  private async policy(epoch: number): Promise<{ minReserveBps: number; floorPerUnit: bigint }> {
    return (await this.public.readContract({
      address: this.vault,
      abi: vaultAbi,
      functionName: "policyAt",
      args: [BigInt(epoch)],
    })) as { minReserveBps: number; floorPerUnit: bigint };
  }

  async minReserveBps(epoch: number): Promise<number> {
    return Number((await this.policy(epoch)).minReserveBps);
  }

  async floor(epoch: number): Promise<number> {
    return Number((await this.policy(epoch)).floorPerUnit);
  }

  /**
   * Addresses that received `rCAP` through a deposit. Scans `Deposit` logs in chunks, starting `OWNER_LOOKBACK`
   * blocks back on the first call and incrementally after that. Public RPCs prune older logs ("pruned history
   * unavailable" past about 5,000 blocks on publicnode), so a chunk that fails is skipped; the planner also counts
   * the owners the gateway has seen.
   */
  async owners(): Promise<Address[]> {
    const latest = await this.public.getBlockNumber();
    let from = this.scannedTo === 0n ? (latest > OWNER_LOOKBACK ? latest - OWNER_LOOKBACK : 0n) : this.scannedTo + 1n;
    while (from <= latest) {
      const to = from + LOG_CHUNK - 1n < latest ? from + LOG_CHUNK - 1n : latest;
      const logs = await this.public
        .getLogs({ address: this.vault, event: DEPOSIT_EVENT, fromBlock: from, toBlock: to })
        .catch(() => []);
      for (const log of logs) if (log.args.owner) this.knownOwners.add(log.args.owner);
      this.scannedTo = to;
      from = to + 1n;
    }
    return [...this.knownOwners];
  }

  /** Runs `task` after every earlier agent transaction has finished, whatever its outcome. */
  private serial<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /**
   * Sends an agent call and waits for it to be mined. Without `gas` the call is simulated first, so a reverting
   * call throws before it reaches the chain. With `gas` it is sent as is, so a revert is mined and visible on the
   * explorer (design D10).
   */
  write(functionName: "openWindow" | "settleSales" | "compound", args: readonly unknown[], gas?: bigint): Promise<Mined> {
    return this.serial(async () => {
      const call = { address: this.vault, abi: vaultAbi, functionName, args, account: this.wallet.account } as never;
      if (gas === undefined) await this.public.simulateContract(call);
      const hash = await this.wallet.writeContract({ ...(call as object), chain: sepolia, gas } as never);
      const receipt = await this.public.waitForTransactionReceipt({ hash });
      return { hash, reverted: receipt.status === "reverted" };
    });
  }
}

function createAgentWallet(config: Config) {
  return createWalletClient({
    account: privateKeyToAccount(config.agentPrivateKey),
    chain: sepolia,
    transport: http(config.rpcUrl),
  });
}
