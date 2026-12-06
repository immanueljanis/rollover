import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "solid" | "alert" | "expired" | "live";

const TONES: Record<BadgeTone, string> = {
  neutral: "border-dashed border-arche-line text-black/70",
  accent: "border-arche-accent text-arche-accent",
  solid: "border-arche-accent bg-arche-accent text-white",
  alert: "border-app-alert bg-app-alert/8 text-app-alert",
  expired: "border-app-expired bg-app-expired/10 text-app-expired-ink",
  live: "border-arche-accent bg-arche-accent/8 text-arche-accent",
};

export function Badge({ tone = "neutral", children, className = "" }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={`arche-mono inline-flex h-[22px] shrink-0 items-center gap-[6px] border px-[7px] text-[11px] leading-none font-medium tracking-[0.04em] whitespace-nowrap uppercase ${TONES[tone]} ${className}`}
    >
      {tone === "live" && <span aria-hidden className="app-live size-[6px] rounded-full bg-arche-accent" />}
      {children}
    </span>
  );
}

const REASONS: Record<string, string> = {
  OverReserve: "Tried to sell units the owners reserved",
  BelowFloor: "Tried to price under the owners' floor",
  WindowExists: "A window for this epoch was already open",
  EpochClosed: "The epoch had already closed",
  EpochTooFar: "The epoch is too far ahead to plan",
  EpochNotStarted: "The epoch had not started",
  WindowSoldOut: "Every sellable unit was already sold",
  NotAgent: "Sender is not the vault's agent",
  NothingToCompound: "No revenue to compound",
  SlippageExceeded: "The swap moved past its slippage limit",
  FeeTooHigh: "Fee above the vault's cap",
};

export function reasonText(reason: string): string {
  return REASONS[reason] ?? "Reverted by the vault";
}

export function ReasonBadge({ reason }: { reason: string }) {
  return <Badge tone={reason === "OverReserve" || reason === "BelowFloor" ? "alert" : "expired"}>{reason}</Badge>;
}
