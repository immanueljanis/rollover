/**
 * The decaying sale price of design D7: `p(t) = max(floor, p0 * (1 - t/T)^alpha)` with
 * `p0 = listPrice * (1 - startDiscount)`. Prices are USDC base units (6 decimals) per capacity unit.
 * A small `alpha` keeps the price high for most of the epoch and drops it near the reset.
 */
export interface PriceCurve {
  readonly listPrice: number;
  readonly floor: number;
  readonly startDiscountBps: number;
  readonly alpha: number;
}

/** Defaults of design D7: start 20% under the list price, `alpha = 0.5`. */
export const DEFAULT_CURVE_SHAPE = { startDiscountBps: 2_000, alpha: 0.5 } as const;

const MAX_BPS = 10_000;

/** The price at the start of the epoch; never below the floor, so the vault accepts it as a window start price. */
export function startPrice(curve: PriceCurve): number {
  return Math.max(curve.floor, Math.floor((curve.listPrice * (MAX_BPS - curve.startDiscountBps)) / MAX_BPS));
}

/** The quote after `elapsed` of `epochLength` seconds, rounded down to a whole base unit and never below the floor. */
export function priceAt(curve: PriceCurve, elapsed: number, epochLength: number): number {
  const left = Math.min(1, Math.max(0, 1 - elapsed / epochLength));
  return Math.max(curve.floor, Math.floor(startPrice(curve) * left ** curve.alpha));
}
