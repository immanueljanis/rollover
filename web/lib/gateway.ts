import type { PriceCurve, Quote } from "@rollover/core";

/** One epoch as the gateway books it. Units are capacity units; `revenue` is USDC base units. */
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

export interface QuoteResponse {
  readonly quote: Quote;
  readonly curve: PriceCurve;
  readonly epochStart: number;
  readonly now: number;
}

/** An agent transaction the vault reverted (design D10). `at` is a unix time. */
export interface Rejection {
  readonly hash: `0x${string}`;
  readonly reason: string;
  readonly epoch: number;
  readonly at: number;
}

export async function getJson<T>(base: string, path: string): Promise<T> {
  const response = await fetch(`${base}${path}`, { cache: "no-store", signal: AbortSignal.timeout(4_000) });
  if (!response.ok) throw new Error(`${path} answered HTTP ${response.status}`);
  return (await response.json()) as T;
}
