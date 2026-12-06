"use client";

import Link from "next/link";
import { useChain, useHealth } from "@/lib/live";
import { countdown, units } from "@/lib/format";
import { DrainBar, useEpochTick } from "../ui/Countdown";

export function EpochPill() {
  const chain = useChain();
  const health = useHealth();
  const info = chain.data?.info;
  const clock = info ? { genesis: info.genesis, length: info.epochLength } : undefined;
  const tick = useEpochTick(clock);
  const gateway = health.error ? "offline" : health.data ? "live" : "connecting";
  const dot = gateway === "live" ? "app-live bg-arche-accent" : gateway === "offline" ? "bg-app-alert" : "bg-black/30";

  return (
    <Link
      href={tick ? `/epoch/${tick.epoch}` : "/dashboard"}
      className="app-focus relative flex h-[36px] shrink-0 flex-col justify-center border border-dashed border-arche-line px-[10px]"
      title={`Gateway ${gateway}${health.data ? `, ${health.data.queued} payments queued` : ""}`}
    >
      <span className="arche-mono app-num flex items-center gap-[8px] text-[12px] leading-none font-medium tracking-normal">
        <span aria-hidden className={`size-[6px] shrink-0 rounded-full ${dot}`} />
        <span className="opacity-60">EPOCH</span>
        <span>{tick ? units(tick.epoch) : "—"}</span>
        <span aria-hidden className="opacity-30">/</span>
        <span className={tick && tick.left <= 10 ? "text-app-expired-ink" : ""}>{tick ? countdown(tick.left) : "–:––"}</span>
        <span className="sr-only">until reset; gateway {gateway}</span>
      </span>
      <DrainBar clock={clock} className="absolute inset-x-0 bottom-0" />
    </Link>
  );
}
