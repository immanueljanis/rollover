import type { Address } from "viem";
import {
  DEFAULT_CURVE_SHAPE,
  NETWORK,
  canSellUnit,
  decodePayment,
  elapsedInEpoch,
  epochAt,
  epochStart,
  ownerAllowance,
  priceAt,
  secondsUntilReset,
  unitsLeft,
  type EpochBook,
  type Payment,
  type PriceCurve,
  type Quote,
} from "@rollover/core";
import type { VaultReader, WindowState } from "../chain.ts";
import type { ProviderReply } from "../provider/provider.ts";
import { paymentSignedByPayer } from "./auth.ts";
import { toSale, type Settler } from "./settler.ts";

/** An HTTP answer from a gateway handler. */
export interface Reply {
  readonly status: number;
  readonly body: unknown;
  readonly headers?: Readonly<Record<string, string>>;
}

/** Per-epoch figures served to the dashboard and the planner (capacity-sales usage metrics, task 8.4). */
export interface EpochRecord {
  readonly epoch: number;
  readonly capacity: number;
  readonly reserve: number;
  readonly sellable: number;
  readonly ownerUsed: number;
  readonly sold: number;
  readonly expired: number;
  readonly revenue: number;
  readonly ownerMisses: number;
  readonly forecast: number;
  readonly baselineExpired: number;
  readonly sellThrough: number;
  readonly closed: boolean;
}

/** A completion source the gateway serves from: the provider, called as the vault. */
export type Complete = (holder: Address, request: Record<string, unknown>) => Promise<ProviderReply>;

type Reader = Pick<
  VaultReader,
  | "vault"
  | "usdc"
  | "clock"
  | "now"
  | "window"
  | "capacity"
  | "shares"
  | "totalShares"
  | "usdcBalance"
  | "authorizationUsed"
  | "floor"
>;

interface EpochState {
  readonly epoch: number;
  window: WindowState;
  checkedAt: number;
  readonly ownerUsedBy: Map<string, number>;
  readonly allowances: Map<string, number>;
  ownerUsed: number;
  sold: number;
  revenue: number;
  ownerMisses: number;
  forecast: number;
}

/** A payment must stay valid this long after it is checked, so a batch settles it before it expires. */
const MIN_VALIDITY = 120;
/** How long a quote stays valid; the price only falls within an epoch, so an old quote never underpays. */
const QUOTE_TTL = 30;
/** While a window is not open yet, the gateway re-reads it at most this often. */
const WINDOW_RECHECK = 3;
const KEPT_EPOCHS = 60;

/**
 * The sales gateway (capacity-sales). Owners use their share of each epoch for free; buyers pay per unit with an
 * EIP-3009 authorization to the vault, only from units the window made sellable, and only after the unit was
 * served. All counters are in memory and keyed by epoch.
 */
export class Gateway {
  private readonly chain: Reader;
  private readonly complete: Complete;
  private readonly settler: Settler;
  private readonly listPrice: number;
  private readonly epochs = new Map<number, EpochState>();
  private readonly loading = new Map<number, Promise<EpochState>>();
  private readonly history = new Map<string, number[]>();
  private readonly inFlight = new Set<string>();

  constructor(chain: Reader, complete: Complete, settler: Settler, listPrice: number) {
    this.chain = chain;
    this.complete = complete;
    this.settler = settler;
    this.listPrice = listPrice;
  }

  currentEpoch(): number {
    return epochAt(this.chain.clock, this.chain.now());
  }

  /** Serves an owner's request inside their allowance; counts a miss when the epoch has no unit left. */
  async ownerRequest(owner: Address, request: Record<string, unknown>): Promise<Reply> {
    const now = this.chain.now();
    const state = await this.state(epochAt(this.chain.clock, now));
    const key = owner.toLowerCase();
    const allowance = await this.allowance(state, owner);
    if (allowance === 0) return { status: 403, body: { error: "address holds no rCAP" } };
    const used = state.ownerUsedBy.get(key) ?? 0;
    const retryAfter = String(secondsUntilReset(this.chain.clock, now));
    if (used >= allowance) {
      return { status: 429, headers: { "retry-after": retryAfter }, body: { error: "owner allowance used", allowance } };
    }
    if (unitsLeft(this.book(state)) === 0) {
      state.ownerMisses += 1;
      return { status: 429, headers: { "retry-after": retryAfter }, body: { error: "no capacity left this epoch" } };
    }
    state.ownerUsedBy.set(key, used + 1);
    state.ownerUsed += 1;
    const reply = await this.complete(this.chain.vault, request);
    if (reply.status !== 200) {
      state.ownerUsedBy.set(key, (state.ownerUsedBy.get(key) ?? 1) - 1);
      state.ownerUsed -= 1;
      if (reply.status === 429) state.ownerMisses += 1;
    }
    return { status: reply.status, body: reply.body };
  }

  /**
   * Answers a buyer: 402 with a quote when unpaid or the payment does not meet it, 409 when the epoch has nothing
   * left to sell, otherwise serves the unit and queues the authorization for settlement. A unit that the provider
   * fails to serve is never settled.
   */
  async buyerRequest(paymentHeader: string | undefined, request: Record<string, unknown>): Promise<Reply> {
    const now = this.chain.now();
    const state = await this.state(epochAt(this.chain.clock, now));
    const quote = this.quoteFor(state, now);
    if (!paymentHeader) return { status: 402, body: { error: "payment required", quote } };
    const payment = decodePayment(paymentHeader);
    if (!payment) return { status: 402, body: { error: "malformed payment header", quote } };
    const problem = await this.checkPayment(payment, quote, now);
    if (problem) return { status: 402, body: { error: problem, quote } };
    if (!canSellUnit(this.book(state))) return { status: 409, body: { error: "sold out for this epoch" } };

    const nonce = payment.authorization.nonce.toLowerCase();
    state.sold += 1;
    this.inFlight.add(nonce);
    try {
      const reply = await this.complete(this.chain.vault, request);
      if (reply.status !== 200) {
        state.sold -= 1;
        return { status: 502, body: { error: "provider failed; payment not settled", upstream: reply.body } };
      }
      state.revenue += Number(payment.authorization.value);
      this.settler.add(toSale(payment));
      return { status: 200, body: reply.body, headers: { "x-payment-response": "queued" } };
    } finally {
      this.inFlight.delete(nonce);
    }
  }

  /** The current quote plus the curve it comes from, so the dashboard draws the same price the gateway charges. */
  async quote(): Promise<{ quote: Quote; curve: PriceCurve; epochStart: number; now: number }> {
    const now = this.chain.now();
    const state = await this.state(epochAt(this.chain.clock, now));
    return {
      quote: this.quoteFor(state, now),
      curve: this.curve(state),
      epochStart: epochStart(this.chain.clock, state.epoch),
      now,
    };
  }

  /** Makes sure `epoch` is tracked, so epochs without traffic still show in the metrics. */
  async track(epoch: number): Promise<void> {
    await this.state(epoch);
  }

  /** Re-reads the window of `epoch`, for example right after the planner opened it. */
  async refresh(epoch: number): Promise<void> {
    const state = await this.state(epoch);
    state.window = await this.readWindow(epoch, state.window);
    state.checkedAt = this.chain.now();
  }

  setForecast(epoch: number, units: number): void {
    const state = this.epochs.get(epoch);
    if (state) state.forecast = units;
  }

  /** Appends each owner's units in `epoch` (zero when idle) to that owner's history. Call once per closed epoch. */
  closeEpoch(epoch: number, owners: readonly Address[]): void {
    const state = this.epochs.get(epoch);
    for (const owner of owners) {
      const key = owner.toLowerCase();
      const history = this.history.get(key) ?? [];
      history.push(state?.ownerUsedBy.get(key) ?? 0);
      this.history.set(key, history);
    }
  }

  /** Owners that made a request or already have history, as lowercase addresses. */
  seenOwners(): Address[] {
    const seen = new Set<string>(this.history.keys());
    for (const state of this.epochs.values()) for (const owner of state.ownerUsedBy.keys()) seen.add(owner);
    return [...seen] as Address[];
  }

  ownerHistory(owner: Address): readonly number[] {
    return this.history.get(owner.toLowerCase()) ?? [];
  }

  /** Units actually used by owners in `epoch`. */
  ownerUsed(epoch: number): number {
    return this.epochs.get(epoch)?.ownerUsed ?? 0;
  }

  metrics(): EpochRecord[] {
    const current = this.currentEpoch();
    return [...this.epochs.values()].sort((a, b) => a.epoch - b.epoch).map((state) => this.record(state, current));
  }

  private record(state: EpochState, current: number): EpochRecord {
    const book = this.book(state);
    const closed = state.epoch < current;
    return {
      epoch: state.epoch,
      capacity: book.capacity,
      reserve: book.reserve,
      sellable: book.sellable,
      ownerUsed: state.ownerUsed,
      sold: state.sold,
      expired: closed ? unitsLeft(book) : 0,
      revenue: state.revenue,
      ownerMisses: state.ownerMisses,
      forecast: state.forecast,
      baselineExpired: Math.max(0, book.capacity - state.ownerUsed),
      sellThrough: book.sellable > 0 ? state.sold / book.sellable : 0,
      closed,
    };
  }

  private async checkPayment(payment: Payment, quote: Quote, now: number): Promise<string | undefined> {
    const auth = payment.authorization;
    if (payment.epoch !== quote.epoch) return "payment names another epoch";
    if (auth.to.toLowerCase() !== this.chain.vault.toLowerCase()) return "payment must pay the vault";
    if (BigInt(auth.value) < BigInt(quote.pricePerUnit)) return "payment is below the current quote";
    if (BigInt(auth.validAfter) > BigInt(now)) return "payment is not valid yet";
    if (BigInt(auth.validBefore) < BigInt(now + MIN_VALIDITY)) return `payment must stay valid for ${MIN_VALIDITY}s`;
    const nonce = auth.nonce.toLowerCase();
    if (this.inFlight.has(nonce) || this.settler.hasNonce(nonce)) return "authorization already used";
    if (!(await paymentSignedByPayer(payment, this.chain.usdc))) return "signature does not match the payer";
    const [used, balance] = await Promise.all([
      this.chain.authorizationUsed(auth.from as Address, auth.nonce as Address),
      this.chain.usdcBalance(auth.from as Address),
    ]);
    if (used) return "authorization already used";
    if (balance < BigInt(auth.value) + this.settler.pendingFor(auth.from)) return "payer balance too low";
    return undefined;
  }

  private quoteFor(state: EpochState, now: number): Quote {
    const clock = this.chain.clock;
    return {
      scheme: "rollover-eip3009",
      network: NETWORK,
      asset: this.chain.usdc,
      payTo: this.chain.vault,
      epoch: state.epoch,
      units: 1,
      pricePerUnit: priceAt(this.curve(state), elapsedInEpoch(clock, now), clock.length),
      expiresAt: Math.min(now + QUOTE_TTL, epochStart(clock, state.epoch + 1)),
    };
  }

  private curve(state: EpochState): PriceCurve {
    return { listPrice: this.listPrice, floor: state.window.floor, ...DEFAULT_CURVE_SHAPE };
  }

  /** The epoch's book; before its window opens, everything is reserved for owners and nothing is sellable. */
  private book(state: EpochState): EpochBook {
    const window = state.window;
    return window.opened
      ? { ...window, ownerUsed: state.ownerUsed, sold: state.sold }
      : { capacity: window.capacity, reserve: window.capacity, sellable: 0, ownerUsed: state.ownerUsed, sold: state.sold };
  }

  private async allowance(state: EpochState, owner: Address): Promise<number> {
    const key = owner.toLowerCase();
    const cached = state.allowances.get(key);
    if (cached !== undefined) return cached;
    const [shares, total] = await Promise.all([this.chain.shares(owner), this.chain.totalShares()]);
    const allowance = ownerAllowance(this.book(state).capacity, shares, total);
    state.allowances.set(key, allowance);
    return allowance;
  }

  private async state(epoch: number): Promise<EpochState> {
    const existing = this.epochs.get(epoch);
    if (existing) {
      if (!existing.window.opened && this.chain.now() - existing.checkedAt >= WINDOW_RECHECK) {
        existing.window = await this.readWindow(epoch, existing.window);
        existing.checkedAt = this.chain.now();
      }
      return existing;
    }
    let loading = this.loading.get(epoch);
    if (!loading) {
      loading = this.load(epoch);
      this.loading.set(epoch, loading);
    }
    return loading;
  }

  private async load(epoch: number): Promise<EpochState> {
    const window = await this.readWindow(epoch);
    const state: EpochState = {
      epoch,
      window,
      checkedAt: this.chain.now(),
      ownerUsedBy: new Map(),
      allowances: new Map(),
      ownerUsed: 0,
      sold: 0,
      revenue: 0,
      ownerMisses: 0,
      forecast: 0,
    };
    this.epochs.set(epoch, state);
    this.loading.delete(epoch);
    for (const old of this.epochs.keys()) if (old < epoch - KEPT_EPOCHS) this.epochs.delete(old);
    return state;
  }

  /** The on-chain window, or before it opens the live capacity and the scheduled floor. */
  private async readWindow(epoch: number, previous?: WindowState): Promise<WindowState> {
    const window = await this.chain.window(epoch);
    if (window.opened) return window;
    const [capacity, floor] = await Promise.all([this.chain.capacity(), this.chain.floor(epoch)]);
    return { ...window, capacity: previous?.capacity || capacity, floor };
  }
}
