/**
 * A vault event that moves `totalAssets` or `totalSupply`. A compound adds CAP and no shares, so it is the only
 * flow that moves the exchange rate; deposits and withdrawals keep it within rounding.
 */
export interface Flow {
  readonly kind: "deposit" | "withdraw" | "compound";
  readonly assets: bigint;
  readonly shares: bigint;
}

export interface RatePoint<F extends Flow> {
  readonly flow: F;
  /** Assets for one whole share (`10 ** decimals` share units) right after `flow`. */
  readonly rate: bigint;
}

/** OpenZeppelin ERC-4626 `convertToAssets` with virtual shares and assets, rounded down. */
export function toAssets(shares: bigint, totalAssets: bigint, totalSupply: bigint, decimalsOffset: number): bigint {
  return (shares * (totalAssets + 1n)) / (totalSupply + 10n ** BigInt(decimalsOffset));
}

/**
 * The rate after every flow, oldest first. A public RPC keeps no archive state, so the walk starts from the vault's
 * totals at the last scanned block and undoes each flow backward. The newest point therefore equals the vault's
 * own `convertToAssets` at that block by construction.
 */
export function rateHistory<F extends Flow>(
  flows: readonly F[],
  totals: { readonly assets: bigint; readonly supply: bigint },
  shareUnit: bigint,
  decimalsOffset: number,
): RatePoint<F>[] {
  let { assets, supply } = totals;
  const points: RatePoint<F>[] = [];
  for (let i = flows.length - 1; i >= 0; i--) {
    const flow = flows[i];
    points.push({ flow, rate: toAssets(shareUnit, assets, supply, decimalsOffset) });
    const sign = flow.kind === "withdraw" ? -1n : 1n;
    assets -= sign * flow.assets;
    supply -= sign * flow.shares;
  }
  return points.reverse();
}
