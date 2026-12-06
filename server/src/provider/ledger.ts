/** One holder's units in one epoch. */
export interface HolderUsage {
  readonly quota: number;
  readonly used: number;
}

/**
 * Per-epoch quotas of the mock provider (capacity-gateway). Counters live in memory; an epoch's unused units are
 * expired once a later epoch has started, and nothing carries over.
 */
export class QuotaLedger {
  private readonly epochs = new Map<number, Map<string, { quota: number; used: number }>>();

  /** Fixes `holder`'s quota for `epoch` the first time it is seen in that epoch; later calls keep the first value. */
  open(epoch: number, holder: string, quota: number): HolderUsage {
    let holders = this.epochs.get(epoch);
    if (!holders) this.epochs.set(epoch, (holders = new Map()));
    let usage = holders.get(holder);
    if (!usage) holders.set(holder, (usage = { quota, used: 0 }));
    return { ...usage };
  }

  isOpen(epoch: number, holder: string): boolean {
    return this.epochs.get(epoch)?.has(holder) ?? false;
  }

  /** Takes one unit; returns false when the holder has none left. `open` must have been called first. */
  take(epoch: number, holder: string): boolean {
    const usage = this.epochs.get(epoch)?.get(holder);
    if (!usage || usage.used >= usage.quota) return false;
    usage.used += 1;
    return true;
  }

  /** Gives back a unit taken for a request that failed upstream. */
  refund(epoch: number, holder: string): void {
    const usage = this.epochs.get(epoch)?.get(holder);
    if (usage && usage.used > 0) usage.used -= 1;
  }

  usage(epoch: number, holder: string): HolderUsage | undefined {
    const usage = this.epochs.get(epoch)?.get(holder);
    return usage && { ...usage };
  }

  /** Units of `epoch` that expired unused, per holder; empty until `current` is past `epoch`. */
  expired(epoch: number, current: number): Map<string, number> {
    const result = new Map<string, number>();
    if (current <= epoch) return result;
    for (const [holder, usage] of this.epochs.get(epoch) ?? []) result.set(holder, usage.quota - usage.used);
    return result;
  }
}
