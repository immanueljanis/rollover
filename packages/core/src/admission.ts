/**
 * Who may use a unit of the epoch's capacity (capacity-sales). Owners have priority: buyers only get units the
 * window made sellable, and never a unit that the unused part of the owners' reserve still needs.
 */
export interface EpochBook {
  readonly capacity: number;
  readonly reserve: number;
  readonly sellable: number;
  readonly ownerUsed: number;
  readonly sold: number;
}

/** Units not yet used by owners or sold to buyers. */
export function unitsLeft(book: EpochBook): number {
  return Math.max(0, book.capacity - book.ownerUsed - book.sold);
}

/**
 * True when one more unit may be sold. Once owners use more than the reserve, their demand is above the forecast,
 * so sales stop for the rest of the epoch and every remaining unit stays with the owners.
 */
export function canSellUnit(book: EpochBook): boolean {
  if (book.sold >= book.sellable || book.ownerUsed > book.reserve) return false;
  return unitsLeft(book) - 1 >= book.reserve - book.ownerUsed;
}

/** An owner's units for the epoch: epoch capacity times the owner's share of all `rCAP`, rounded down. */
export function ownerAllowance(capacity: number, shares: bigint, totalShares: bigint): number {
  if (totalShares === 0n) return 0;
  return Number((BigInt(capacity) * shares) / totalShares);
}
