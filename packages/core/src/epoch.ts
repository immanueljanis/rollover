/**
 * Epoch timing, mirrored from `RolloverVault.currentEpoch` and `epochStart` so that every unit agrees with the
 * vault on which epoch a timestamp belongs to. Times are unix seconds.
 */
export interface EpochClock {
  readonly genesis: number;
  readonly length: number;
}

/** The epoch that contains `now`. */
export function epochAt(clock: EpochClock, now: number): number {
  return Math.floor((now - clock.genesis) / clock.length);
}

/** Unix time at which `epoch` starts. */
export function epochStart(clock: EpochClock, epoch: number): number {
  return clock.genesis + epoch * clock.length;
}

/** Seconds that have passed in the epoch that contains `now`. */
export function elapsedInEpoch(clock: EpochClock, now: number): number {
  return now - epochStart(clock, epochAt(clock, now));
}

/** Seconds until the next epoch starts, which is when every unused unit expires. */
export function secondsUntilReset(clock: EpochClock, now: number): number {
  return clock.length - elapsedInEpoch(clock, now);
}
