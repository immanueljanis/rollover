import { formatUnits, type Address } from "viem";
import type { VaultLog, VaultSnapshot } from "./chain";
import type { EpochRecord } from "./gateway";
import { rateHistory, type Flow } from "./rate";

type LogOf<N extends VaultLog["eventName"]> = Extract<VaultLog, { eventName: N }>;
export type SaleLog = LogOf<"SaleSettled">;
export type WindowLog = LogOf<"WindowOpened">;
export type CompoundLog = LogOf<"Compounded">;

type RateFlow = Flow & { readonly log: VaultLog };

/** Unix time of a log; estimated from the block gap at 12 s per block when the RPC omits `blockTimestamp`. */
export function logTime(log: VaultLog, snap: VaultSnapshot): number {
  return log.blockTimestamp !== undefined && log.blockTimestamp !== null
    ? Number(log.blockTimestamp)
    : snap.block.timestamp - Number(snap.block.number - log.blockNumber) * 12;
}

export function logKey(log: VaultLog): string {
  return `${log.transactionHash}-${log.logIndex}`;
}

/** Gateway times are unix seconds; tolerate milliseconds so a server change never shows dates in 58000 AD. */
export function toSeconds(at: number): number {
  return at > 1e12 ? at / 1_000 : at;
}

export interface CompoundPoint {
  readonly log: VaultLog;
  readonly capOut: bigint;
  readonly revenue: bigint | null;
  readonly fee: bigint | null;
  readonly rate: number;
  readonly time: number;
}

export interface RatePoint {
  readonly time: number;
  readonly rate: number;
  readonly note: string;
}

/** The rCAP rate history walked back from the snapshot's totals, plus the vault's sales and windows. */
export function deriveVault(snap: VaultSnapshot) {
  const { info, state, logs } = snap;
  const flows = logs.flatMap((log): RateFlow[] => {
    if (log.eventName === "Deposit") return [{ kind: "deposit", assets: log.args.assets, shares: log.args.shares, log }];
    if (log.eventName === "Withdraw") return [{ kind: "withdraw", assets: log.args.assets, shares: log.args.shares, log }];
    if (log.eventName === "Compounded") return [{ kind: "compound", assets: log.args.capOut, shares: 0n, log }];
    return [];
  });
  const history = rateHistory(
    flows,
    { assets: state.totalAssets, supply: state.totalSupply },
    10n ** BigInt(info.decimals),
    info.decimals - info.assetDecimals,
  );
  const toRate = (rate: bigint) => Number(formatUnits(rate, info.assetDecimals));
  const firstIndex = history.findIndex((point) => point.flow.kind === "deposit");
  const first = firstIndex >= 0 ? history[firstIndex] : undefined;
  const compounds: CompoundPoint[] = history
    .slice(Math.max(firstIndex, 0))
    .filter((point) => point.flow.kind === "compound")
    .map((point) => {
      const args = point.flow.log.eventName === "Compounded" ? point.flow.log.args : null;
      return {
        log: point.flow.log,
        capOut: point.flow.assets,
        revenue: args?.revenue ?? null,
        fee: args?.fee ?? null,
        rate: toRate(point.rate),
        time: logTime(point.flow.log, snap),
      };
    });
  const ratePoints: RatePoint[] = first
    ? [
        { time: logTime(first.flow.log, snap), rate: toRate(first.rate), note: "First deposit" },
        ...compounds.map((c) => ({
          time: c.time,
          rate: c.rate,
          note: `Compound +${Number(formatUnits(c.capOut, info.assetDecimals)).toFixed(4)} ${info.assetSymbol}`,
        })),
      ]
    : [];
  const rate = toRate(state.rate);
  const sales = logs.filter((log): log is SaleLog => log.eventName === "SaleSettled");
  const windows = logs.filter((log): log is WindowLog => log.eventName === "WindowOpened");
  return {
    rate,
    firstRate: first ? toRate(first.rate) : null,
    change: first ? rate / toRate(first.rate) - 1 : null,
    ratePoints,
    compounds,
    sales,
    windows,
  };
}

export type DerivedVault = ReturnType<typeof deriveVault>;

export function buyersOf(sales: readonly SaleLog[]): Address[] {
  return sales.map((log) => log.args.buyer);
}

/** Capacity used with Rollover (owner + sold) against the no-sale baseline (owner only), over closed epochs. */
export function utilization(epochs: readonly EpochRecord[]) {
  const closed = epochs.filter((e) => e.closed);
  const sum = (pick: (e: EpochRecord) => number) => closed.reduce((total, e) => total + pick(e), 0);
  const capacity = sum((e) => e.capacity);
  const owner = sum((e) => e.ownerUsed);
  const sold = sum((e) => e.sold);
  const share = (value: number) => (capacity ? value / capacity : 0);
  return {
    epochs: closed.length,
    capacity,
    owner,
    sold,
    expired: sum((e) => e.expired),
    baselineExpired: sum((e) => e.baselineExpired),
    revenue: sum((e) => e.revenue),
    withRollover: share(owner + sold),
    baseline: share(owner),
    gain: share(sold),
  };
}

export function clockSeconds(unixSeconds: number): string {
  return new Date(unixSeconds * 1_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
