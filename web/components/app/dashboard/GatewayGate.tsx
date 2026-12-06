import type { ReactNode } from "react";
import { clockTime } from "@/lib/format";
import type { Polled } from "@/lib/hooks";
import { EmptyState, Loading } from "../ui/EmptyState";

/** Gateway data, or why it is missing: still loading, offline before any answer, or offline after one (stale). */
export function GatewayGate({ polled, what, children }: { polled: Polled<unknown>; what: string; children: ReactNode }) {
  if (!polled.data) {
    return polled.error ? (
      <EmptyState tone="alert" title="Gateway offline">
        Cannot load {what}: <span className="text-black">{polled.error}</span>. On-chain panels keep updating; retrying every few seconds.
      </EmptyState>
    ) : (
      <Loading label={`Loading ${what} from the gateway…`} />
    );
  }
  return (
    <>
      {polled.error && <StaleNote error={polled.error} at={polled.at} />}
      <div className={`flex min-w-0 flex-1 flex-col ${polled.error ? "opacity-60" : ""}`}>{children}</div>
    </>
  );
}

export function StaleNote({ error, at }: { error: string; at?: number }) {
  return (
    <p role="status" className="arche-mono mb-[12px] flex items-center gap-[8px] text-[12px] text-app-alert">
      <span aria-hidden className="size-[6px] rounded-full bg-app-alert" />
      Gateway error ({error}); showing data from {at ? clockTime(at / 1_000) : "earlier"}.
    </p>
  );
}

export function Banner({ tone, children }: { tone: "alert" | "muted"; children: ReactNode }) {
  return (
    <div
      role={tone === "alert" ? "alert" : "status"}
      className={`arche-mono mb-[16px] flex items-start gap-[10px] border border-dashed px-[16px] py-[12px] text-[12px] leading-[18px] ${
        tone === "alert" ? "border-app-alert/60 bg-app-alert/5 text-black" : "border-arche-line text-app-muted"
      }`}
    >
      <span aria-hidden className={`mt-[6px] size-[6px] shrink-0 rounded-full ${tone === "alert" ? "bg-app-alert" : "bg-black/30"}`} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
