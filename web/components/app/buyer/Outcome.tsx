"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/app/ui/Badge";
import { EmptyState } from "@/components/app/ui/EmptyState";
import { TxLink } from "@/components/app/ui/TxLink";
import { ActionButton } from "@/components/app/wallet/ActionButton";
import { CIRCLE_FAUCET } from "@/components/app/wallet/config";
import { ConnectButton } from "@/components/app/wallet/ConnectButton";
import { countdown, units, usd } from "@/lib/format";
import type { Failure, Run } from "./usePayAndAsk";
import type { Settlement } from "./useSettlement";

const SLOW_AFTER_MS = 60_000;

function failureCopy(failure: Failure, nextEpochIn: number | null): { title: string; body: ReactNode; action?: "retry" | "connect" } {
  switch (failure.kind) {
    case "sold-out":
      return {
        title: "Sold out this epoch",
        body: (
          <>
            Every unit the agent may sell this epoch is gone; the owners&apos; reserve is never sold. A fresh window opens in{" "}
            <strong className="text-black">{nextEpochIn === null ? "under a minute" : countdown(nextEpochIn)}</strong>. Nothing was charged.
          </>
        ),
        action: "retry",
      };
    case "provider":
      return {
        title: "The model failed. You were not charged.",
        body: "The gateway only queues a payment for settlement after the model answers. Your signed authorization was discarded and no USDC moved.",
        action: "retry",
      };
    case "rejected":
      return { title: "Signature rejected", body: "You declined in your wallet, so nothing was sent and nothing was charged.", action: "retry" };
    case "wrong-network":
      return { title: "Switch to Sepolia", body: "The USDC signature is bound to Sepolia (11155111). Switch networks and try again.", action: "connect" };
    case "balance":
      return {
        title: "Not enough Sepolia USDC",
        body: (
          <>
            The gateway checked your balance before accepting the payment. Top up at{" "}
            <a href={CIRCLE_FAUCET} target="_blank" rel="noreferrer" className="app-link">
              faucet.circle.com ↗
            </a>{" "}
            and retry. Nothing was charged.
          </>
        ),
        action: "retry",
      };
    case "payment":
      return { title: "Payment refused", body: `The gateway answered: “${failure.message}”. No USDC moved.`, action: "retry" };
    case "network":
      return { title: "Gateway unreachable", body: `${failure.message}. Nothing was charged.`, action: "retry" };
    case "unknown":
      return { title: "Something went wrong", body: failure.message, action: "retry" };
  }
}

export function Outcome({
  run,
  settlement,
  now,
  nextEpochIn,
  onRetry,
}: {
  run: Run;
  settlement: Settlement | null;
  now: number;
  nextEpochIn: number | null;
  onRetry: () => void;
}) {
  if (run.phase === "failed") {
    const copy = failureCopy(run.failure, nextEpochIn);
    return (
      <EmptyState
        tone="alert"
        title={copy.title}
        action={copy.action === "connect" ? <ConnectButton /> : <ActionButton label="Try again" hoverLabel="Get a new quote" onClick={onRetry} />}
      >
        {copy.body}
      </EmptyState>
    );
  }

  if (run.phase !== "answered") {
    return (
      <EmptyState title={run.phase === "idle" ? "Your answer appears here" : "Working…"}>
        {run.phase === "idle"
          ? "Ask something above. You will see the quote, your signature, the payment and the on-chain settlement, step by step."
          : "Follow the steps above. Nothing is charged unless the model answers."}
      </EmptyState>
    );
  }

  const slow = settlement?.status === "waiting" && now - run.answeredAt > SLOW_AFTER_MS;
  return (
    <div className="flex flex-col gap-[20px]">
      <div className="max-h-[420px] overflow-y-auto border border-dashed border-arche-line bg-white px-[18px] py-[16px]">
        <p className="arche-mono text-[14px] leading-[22px] whitespace-pre-wrap text-black">{run.answer}</p>
      </div>
      <dl className="arche-mono grid grid-cols-3 gap-[12px] text-[12px] leading-[18px] phone:grid-cols-1">
        <div>
          <dt className="text-app-faint">Paid</dt>
          <dd className="app-num text-[18px] leading-[26px] text-black">{usd(run.quote.pricePerUnit)}</dd>
          <dd className="text-app-muted">{units(run.quote.pricePerUnit)} base units · 1 unit</dd>
        </div>
        <div>
          <dt className="text-app-faint">Epoch</dt>
          <dd className="app-num text-[18px] leading-[26px] text-black">{run.quote.epoch}</dd>
          <dd className="text-app-muted">{run.requoted ? "re-signed after the epoch rolled" : "quote honoured"}</dd>
        </div>
        <div>
          <dt className="text-app-faint">Settlement</dt>
          <dd className="text-[14px] leading-[26px] text-black">
            {settlement?.status === "settled" ? (
              <TxLink hash={settlement.hash} label="SaleSettled" className="text-[14px]" />
            ) : settlement?.status === "dropped" ? (
              <span className="text-app-alert">Dropped, not charged</span>
            ) : (
              <Badge tone="live">Settles on-chain in ~15 s</Badge>
            )}
          </dd>
          <dd className="text-app-muted">
            {settlement?.status === "settled"
              ? `Block ${settlement.blockNumber.toString()} · USDC is in the vault`
              : settlement?.status === "dropped"
                ? settlement.reason
                : slow
                  ? "Taking longer than usual; still watching the chain."
                  : "Watching SaleSettled for your address…"}
          </dd>
        </div>
      </dl>
    </div>
  );
}
