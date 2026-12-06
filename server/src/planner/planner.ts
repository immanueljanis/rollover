import { BaseError, ContractFunctionRevertedError, type Address, type Hash } from "viem";
import {
  DEFAULT_CURVE_SHAPE,
  elapsedInEpoch,
  epochAt,
  forecastOwner,
  minReserve,
  ownerAllowance,
  proposeWindow,
  startPrice,
} from "@rollover/core";
import type { Mined, VaultReader } from "../chain.ts";
import type { Gateway } from "../gateway/gateway.ts";

/** The chain calls the planner needs beyond plain reads. */
export interface PlannerChain
  extends Pick<VaultReader, "vault" | "clock" | "now" | "window" | "capacity" | "shares" | "totalShares" | "usdcBalance" | "minReserveBps" | "floor"> {
  owners(): Promise<Address[]>;
  /** The vault's epoch at the latest block, which trails the wall clock by up to one block. */
  chainEpoch(): Promise<number>;
  write(functionName: "openWindow" | "compound", args: readonly unknown[], gas?: bigint): Promise<Mined>;
}

/** A window proposal the vault refused; `hash` is set when the revert was mined on purpose (design D10). */
export interface Rejection {
  readonly hash?: Hash;
  readonly reason: string;
  readonly epoch: number;
  readonly at: number;
}

/** Gas for the scripted rejections. Set explicitly so the wallet sends without estimating and the revert is mined. */
const REJECTION_GAS = 2_000_000n;
const TICK_MS = 2_000;

/** The revert's custom error name, for example `OverReserve`, or the first line of any other error. */
export function revertReason(error: unknown): string {
  if (error instanceof BaseError) {
    const reverted = error.walk((cause) => cause instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError) return reverted.data?.errorName ?? reverted.shortMessage;
    return error.shortMessage;
  }
  return String(error).split("\n")[0];
}

/**
 * The planning loop (sell-planning, revenue-compounding). Each epoch it opens the next epoch's window from a P90
 * forecast of owner demand as soon as the chain has reached the epoch, compounds the revenue received so far at
 * mid-epoch, and closes the finished epoch's owner history. Every agent transaction is logged. The next window goes
 * out at the start of the epoch, not at mid-epoch, because the agent's transactions share one queue with the
 * settlement batches: under buyer load a mid-epoch window was mined after its epoch had started.
 */
export class Planner {
  readonly rejections: Rejection[] = [];
  readonly log: { at: number; epoch: number; message: string }[] = [];
  private readonly chain: PlannerChain;
  private readonly gateway: Gateway;
  private readonly listPrice: number;
  private readonly tried = new Set<number>();
  private readonly compounded = new Set<number>();
  private lastEpoch: number | undefined;
  private demoPending = false;
  private running = false;
  private timer: NodeJS.Timeout | undefined;

  constructor(chain: PlannerChain, gateway: Gateway, listPrice: number) {
    this.chain = chain;
    this.gateway = gateway;
    this.listPrice = listPrice;
  }

  start(): void {
    this.timer = setInterval(() => void this.tick(), TICK_MS);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  /** Queues the scripted rejections (task 8.5) before the next window the planner opens. */
  requestRejectionDemo(): void {
    this.demoPending = true;
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const now = this.chain.now();
      const epoch = epochAt(this.chain.clock, now);
      if (epoch !== this.lastEpoch) {
        if (this.lastEpoch !== undefined) this.gateway.closeEpoch(this.lastEpoch, await this.owners());
        this.lastEpoch = epoch;
        await this.gateway.track(epoch);
      }
      if (!this.tried.has(epoch)) await this.open(epoch);
      if (!this.tried.has(epoch + 1) && (await this.chain.chainEpoch()) >= epoch) await this.open(epoch + 1);
      if (elapsedInEpoch(this.chain.clock, now) >= this.chain.clock.length / 2 && !this.compounded.has(epoch)) {
        await this.compound(epoch);
      }
    } catch (error) {
      this.note(this.lastEpoch ?? 0, `tick failed: ${revertReason(error)}`);
    } finally {
      this.running = false;
    }
  }

  /**
   * Opens `epoch`'s window unless it is open already; retries once with the policy minimum on `OverReserve`. An
   * `EpochTooFar` means the node answered from a block before the epoch began, so the next tick tries again.
   */
  private async open(epoch: number): Promise<void> {
    this.tried.add(epoch);
    if ((await this.chain.window(epoch)).opened) return;
    const capacity = await this.chain.capacity();
    if (capacity === 0) return this.note(epoch, "no capacity deposited; no window opened");
    const [minReserveBps, floor, forecasts] = await Promise.all([
      this.chain.minReserveBps(epoch),
      this.chain.floor(epoch),
      this.forecasts(capacity),
    ]);
    const plan = proposeWindow(capacity, minReserveBps, forecasts);
    const price = startPrice({ listPrice: this.listPrice, floor, ...DEFAULT_CURVE_SHAPE });
    if (this.demoPending) {
      this.demoPending = false;
      await this.sendRejections(epoch, capacity, minReserve(capacity, minReserveBps), floor);
    }
    const demand = forecasts.reduce((sum, units) => sum + units, 0);
    try {
      await this.openWith(epoch, plan.reserve, plan.sellable, price, demand);
    } catch (error) {
      const reason = revertReason(error);
      if (reason === "EpochTooFar") return void this.tried.delete(epoch);
      this.rejections.push({ reason, epoch, at: this.chain.now() });
      this.note(epoch, `window rejected: ${reason}`);
      if (reason !== "OverReserve") return;
      const reserve = minReserve(await this.chain.capacity(), minReserveBps);
      try {
        await this.openWith(epoch, reserve, (await this.chain.capacity()) - reserve, price, demand);
      } catch (retryError) {
        this.note(epoch, `retry rejected: ${revertReason(retryError)}`);
      }
    }
  }

  private async openWith(epoch: number, reserve: number, sellable: number, price: number, demand: number) {
    const mined = await this.chain.write("openWindow", [BigInt(epoch), BigInt(reserve), BigInt(sellable), BigInt(price)]);
    await this.gateway.refresh(epoch);
    this.gateway.setForecast(epoch, demand);
    this.note(epoch, `window opened: reserve ${reserve}, sellable ${sellable}, start ${price} (${mined.hash})`);
  }

  /** Each owner's forecast: P90 of their history, or their full allowance when they have none. */
  private async forecasts(capacity: number): Promise<number[]> {
    const [owners, total] = await Promise.all([this.owners(), this.chain.totalShares()]);
    const shares = await Promise.all(owners.map((owner) => this.chain.shares(owner)));
    return owners
      .map((owner, i) => ({ owner, shares: shares[i] }))
      .filter((entry) => entry.shares > 0n)
      .map((entry) => forecastOwner(this.gateway.ownerHistory(entry.owner), ownerAllowance(capacity, entry.shares, total)));
  }

  /** Owners from deposit logs plus the owners the gateway has seen, without duplicates. */
  private async owners(): Promise<Address[]> {
    const all = [...(await this.chain.owners()), ...this.gateway.seenOwners()];
    return [...new Set(all.map((owner) => owner.toLowerCase()))] as Address[];
  }

  /** Swaps the vault's USDC revenue into CAP once per epoch; nothing to do while the vault holds no USDC. */
  private async compound(epoch: number): Promise<void> {
    this.compounded.add(epoch);
    if ((await this.chain.usdcBalance(this.chain.vault)) === 0n) return;
    try {
      const mined = await this.chain.write("compound", [0n]);
      this.note(epoch, `compounded (${mined.hash})`);
    } catch (error) {
      this.note(epoch, `compound failed: ${revertReason(error)}`);
    }
  }

  /** Sends one over-reserve and one below-floor window with an explicit gas limit, so both reverts are mined. */
  private async sendRejections(epoch: number, capacity: number, policyReserve: number, floor: number): Promise<void> {
    const tries = [
      { reason: "OverReserve", reserve: policyReserve - 1, price: floor },
      { reason: "BelowFloor", reserve: policyReserve, price: floor - 1 },
    ];
    for (const attempt of tries) {
      if (attempt.reserve < 0 || attempt.price < 0) continue;
      const args = [BigInt(epoch), BigInt(attempt.reserve), BigInt(capacity - attempt.reserve), BigInt(attempt.price)];
      const mined = await this.chain.write("openWindow", args, REJECTION_GAS);
      this.rejections.push({ hash: mined.hash, reason: mined.reverted ? attempt.reason : "not reverted", epoch, at: this.chain.now() });
      this.note(epoch, `scripted ${attempt.reason}: ${mined.reverted ? "reverted" : "NOT reverted"} (${mined.hash})`);
    }
  }

  private note(epoch: number, message: string): void {
    const entry = { at: this.chain.now(), epoch, message };
    this.log.push(entry);
    if (this.log.length > 500) this.log.shift();
    console.log(`[planner] epoch ${epoch}: ${message}`);
  }
}
