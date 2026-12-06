/**
 * A buyer agent's purchase rules (buyer-agent): buy only below both the provider list price and the agent's own
 * maximum, and never past the run budget. Amounts are USDC base units (6 decimals).
 */
export interface BuyerLimits {
  readonly listPrice: number;
  readonly maxPrice: number;
  readonly budget: number;
}

export type Decision = "buy" | "above-list" | "above-max" | "budget";

/** Checked before signing, so the budget is enforced before any money is committed. */
export function decide(price: number, spent: number, limits: BuyerLimits): Decision {
  if (price >= limits.listPrice) return "above-list";
  if (price >= limits.maxPrice) return "above-max";
  if (spent + price > limits.budget) return "budget";
  return "buy";
}

/** End-of-run spend report: what was bought, what it cost, and what the same requests cost at list price. */
export interface SpendReport {
  readonly bought: number;
  readonly paid: number;
  readonly atListPrice: number;
  readonly saved: number;
  readonly skipped: number;
  readonly complete: boolean;
}

export function spendReport(prices: readonly number[], listPrice: number, skipped: number, needed: number): SpendReport {
  const paid = prices.reduce((sum, price) => sum + price, 0);
  const atListPrice = prices.length * listPrice;
  return { bought: prices.length, paid, atListPrice, saved: atListPrice - paid, skipped, complete: prices.length >= needed };
}

/** Units an owner simulator uses in `epoch`: a base load with a burst every fourth epoch. */
export function ownerDemand(epoch: number, base: number, burst: number): number {
  return epoch % 4 === 3 ? base + burst : base;
}
