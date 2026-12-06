/**
 * Sell planning rules of design D7 (sell-planning): a high-quantile forecast per owner and a reserve proposal that
 * never goes under the policy minimum or over capacity.
 */
export const FORECAST_WINDOW = 12;
export const FORECAST_QUANTILE = 0.9;

/**
 * Nearest-rank quantile of an owner's last `FORECAST_WINDOW` epochs. An owner without history is forecast at the
 * full allowance, because nothing yet shows they will use less.
 */
export function forecastOwner(history: readonly number[], allowance: number): number {
  const recent = history.slice(-FORECAST_WINDOW);
  if (recent.length === 0) return allowance;
  const sorted = [...recent].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(FORECAST_QUANTILE * sorted.length) - 1)];
}

/** The policy minimum reserve in units, rounded up the same way the vault rounds it. */
export function minReserve(capacity: number, minReserveBps: number): number {
  return Math.ceil((capacity * minReserveBps) / 10_000);
}

/** Reserve = max(sum of forecasts, policy minimum), capped at capacity; the rest is sellable. */
export function proposeWindow(
  capacity: number,
  minReserveBps: number,
  forecasts: readonly number[],
): { reserve: number; sellable: number } {
  const demand = forecasts.reduce((sum, units) => sum + units, 0);
  const reserve = Math.min(capacity, Math.max(demand, minReserve(capacity, minReserveBps)));
  return { reserve, sellable: capacity - reserve };
}
