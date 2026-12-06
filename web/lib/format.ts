import { formatUnits } from "viem";

const integer = new Intl.NumberFormat("en-US");

export function units(value: number | bigint): string {
  return integer.format(value);
}

/** USDC base units (6 decimals) as dollars; amounts under $1 keep four decimals so per-unit prices stay legible. */
export function usd(base: number | bigint): string {
  const dollars = Number(base) / 1e6;
  return `$${dollars.toLocaleString("en-US", { minimumFractionDigits: dollars < 1 ? 4 : 2, maximumFractionDigits: dollars < 1 ? 4 : 2 })}`;
}

export function token(value: bigint, decimals: number, digits = 2): string {
  return Number(formatUnits(value, decimals)).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function signedPct(ratio: number, digits = 2): string {
  const pct = ratio * 100;
  return `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(digits)}%`;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function countdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Relative time from unix seconds `then` to `now`. */
export function ago(then: number, now: number): string {
  const s = Math.max(0, Math.round(now - then));
  if (s < 60) return `${s}s ago`;
  if (s < 3_600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3_600)}h ago`;
  return `${Math.floor(s / 86_400)}d ago`;
}

export function clockTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
