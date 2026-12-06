"use client";

import { epochAt, secondsUntilReset, type EpochClock } from "@rollover/core";
import { countdown } from "@/lib/format";
import { useNow } from "@/lib/hooks";

/** Wall-clock position in the epoch; `null` until the browser clock and the vault's clock are both known. */
export function useEpochTick(clock: EpochClock | undefined) {
  const now = useNow();
  if (!clock || !now) return null;
  const t = now / 1_000;
  const left = secondsUntilReset(clock, t);
  return { epoch: epochAt(clock, t), left, fraction: left / clock.length };
}

export function Countdown({ clock, warnAt = 10, className = "" }: { clock: EpochClock | undefined; warnAt?: number; className?: string }) {
  const tick = useEpochTick(clock);
  return (
    <span className={`arche-mono app-num ${tick && tick.left <= warnAt ? "text-app-expired-ink" : ""} ${className}`}>
      {tick ? countdown(tick.left) : "–:––"}
    </span>
  );
}

export function DrainBar({ clock, className = "" }: { clock: EpochClock | undefined; className?: string }) {
  const tick = useEpochTick(clock);
  const fraction = tick?.fraction ?? 0;
  return (
    <div role="presentation" className={`h-[2px] w-full bg-arche-accent/15 ${className}`}>
      <div
        className={`app-drain h-full origin-left ${fraction < 0.15 ? "bg-app-expired" : "bg-arche-accent"}`}
        style={{ transform: `scaleX(${fraction})` }}
      />
    </div>
  );
}
