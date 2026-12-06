"use client";

import { useState } from "react";
import type { Address } from "viem";
import { Panel } from "@/components/app/ui/Panel";
import { TxLink } from "@/components/app/ui/TxLink";
import { ActionButton } from "@/components/app/wallet/ActionButton";
import { useWallet } from "@/components/app/wallet/useWallet";
import { usd } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { FlowSteps, type FlowStepView, type StepStatus } from "./FlowSteps";
import { Outcome } from "./Outcome";
import { usePayAndAsk, type FlowStep, type Run } from "./usePayAndAsk";
import { useSettlement, type Settlement } from "./useSettlement";
import { useUsdcBalance } from "./useUsdcBalance";

const ORDER: readonly FlowStep[] = ["quote", "sign", "pay", "answer", "settle"];
const SAMPLES = ["Why does unused AI credit expire?", "Explain EIP-3009 in two sentences.", "A haiku about capacity that rolls over."];
const MAX_PROMPT = 1_000;

function statusAt(cursor: number, failed: boolean): Record<FlowStep, StepStatus> {
  const at = (i: number): StepStatus => (i < cursor ? "done" : i === cursor ? (failed ? "failed" : "active") : "todo");
  return { quote: at(0), sign: at(1), pay: at(2), answer: at(3), settle: at(4) };
}

function statuses(run: Run, settlement: Settlement | null): Record<FlowStep, StepStatus> {
  switch (run.phase) {
    case "idle":
      return statusAt(-1, false);
    case "quoting":
      return statusAt(0, false);
    case "signing":
      return statusAt(1, false);
    case "paying":
      return statusAt(2, false);
    case "answered":
      return settlement?.status === "settled" ? statusAt(ORDER.length, false) : statusAt(4, settlement?.status === "dropped");
    case "failed":
      return statusAt(ORDER.indexOf(run.step), true);
  }
}

function deriveSteps(run: Run, settlement: Settlement | null): FlowStepView[] {
  const status = statuses(run, settlement);
  const quote = run.phase === "idle" || run.phase === "quoting" ? undefined : run.quote;
  return [
    {
      id: "quote",
      title: "Quote",
      status: status.quote,
      detail: quote ? `HTTP 402 · epoch ${quote.epoch} · ${usd(quote.pricePerUnit)} per unit` : "POST the prompt unpaid. The gateway answers HTTP 402 with a price.",
    },
    {
      id: "sign",
      title: "Sign",
      status: status.sign,
      detail:
        run.phase === "signing"
          ? run.requoted
            ? "The epoch rolled over. Sign the new, lower quote."
            : "Confirm in your wallet. Typed data only: no gas, no approval."
          : status.sign === "done" && quote
            ? `ReceiveWithAuthorization: ${usd(quote.pricePerUnit)} to the vault, valid 1 h.`
            : "EIP-3009 authorization that pays the vault, never the agent.",
    },
    {
      id: "pay",
      title: "Pay",
      status: status.pay,
      detail: run.phase === "paying" ? "Resending with the x-payment header…" : status.pay === "done" ? "Signature verified · payment queued." : "Resend the prompt with the signature in x-payment.",
    },
    {
      id: "answer",
      title: "Answer",
      status: status.answer,
      detail: status.answer === "done" ? "Model replied. Read it below." : status.answer === "failed" ? "Provider failed. Not charged." : "The gateway calls the model (max 256 tokens).",
    },
    {
      id: "settle",
      title: "Settled",
      status: status.settle,
      detail:
        settlement?.status === "settled" ? (
          <TxLink hash={settlement.hash} label="SaleSettled on Etherscan" />
        ) : settlement?.status === "dropped" ? (
          "Dropped before settlement. Not charged."
        ) : status.settle === "active" ? (
          "Agent batches settlement in ~15 s…"
        ) : (
          "USDC moves into the vault on-chain. The agent pays the gas."
        ),
    },
  ];
}

export function BuyerFlow({
  gatewayUrl,
  asset,
  price,
  nextEpochIn,
  className = "",
}: {
  gatewayUrl: string | null | undefined;
  asset: Address | undefined;
  price: number | undefined;
  nextEpochIn: number | null;
  className?: string;
}) {
  const wallet = useWallet();
  const buyer = wallet.kind === "ready" ? wallet.address : undefined;
  const { run, busy, payAndAsk } = usePayAndAsk(gatewayUrl, buyer);
  const [prompt, setPrompt] = useState("");
  const now = useNow();
  const balance = useUsdcBalance(asset, buyer);
  const settlement = useSettlement(
    run.phase === "answered" && gatewayUrl && buyer ? { gatewayUrl, buyer, quote: run.quote, nonce: run.nonce, fromBlock: run.fromBlock } : null,
  );
  const short = balance.data !== undefined && price !== undefined && balance.data < BigInt(price);
  const blocked = !buyer ? "Connect a Sepolia wallet first." : !gatewayUrl ? "Waiting for the gateway URL from ENS…" : short ? "Top up Sepolia USDC first." : null;
  const submit = () => {
    const text = prompt.trim();
    if (text && !busy && !blocked) void payAndAsk(text);
  };

  return (
    <div className={`grid grid-cols-12 gap-[20px] ${className}`}>
      <Panel
        eyebrow="Try as a buyer"
        title="Ask the model. Pay only for this request."
        description="No account, no API key. Your prompt buys one unit of capacity an owner will not use this epoch."
        className="col-span-12"
      >
        <form
          className="flex flex-col gap-[14px]"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label htmlFor="buyer-prompt" className="sr-only">
            Prompt
          </label>
          <textarea
            id="buyer-prompt"
            value={prompt}
            maxLength={MAX_PROMPT}
            rows={3}
            disabled={busy}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit();
            }}
            placeholder="Ask anything…"
            className="wl-field w-full resize-y px-[14px] py-[12px] text-[14px] leading-[22px]"
          />
          <div className="flex flex-wrap items-center gap-[8px]">
            {SAMPLES.map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={busy}
                onClick={() => setPrompt(sample)}
                className="wl-btn arche-mono cursor-pointer border border-dashed border-arche-line px-[10px] py-[5px] text-[12px] leading-[16px] text-black/70 hover:text-arche-accent"
              >
                {sample}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-[10px]">
            <ActionButton
              type="submit"
              size="large"
              label={busy ? "Working…" : price !== undefined ? `Pay ${usd(price)} & ask` : "Pay & ask"}
              hoverLabel={busy ? "Working…" : "Sign · pay · answer"}
              disabled={busy || Boolean(blocked) || !prompt.trim()}
            />
            <p className="arche-mono text-[12px] leading-[18px] text-app-muted">{blocked ?? "You are charged only if the model answers."}</p>
          </div>
        </form>
        <div className="mt-[28px]">
          <FlowSteps steps={deriveSteps(run, settlement)} />
        </div>
      </Panel>
      <Panel eyebrow="Result" className="col-span-12">
        <Outcome run={run} settlement={settlement} now={now} nextEpochIn={nextEpochIn} onRetry={submit} />
      </Panel>
    </div>
  );
}
