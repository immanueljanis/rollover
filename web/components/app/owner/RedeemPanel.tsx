"use client";

import { vaultAbi } from "@rollover/core";
import { useState } from "react";
import { formatUnits, type Address } from "viem";
import { useReadContract, useWriteContract } from "wagmi";
import { Panel } from "@/components/app/ui/Panel";
import { ActionButton } from "@/components/app/wallet/ActionButton";
import { TxStep } from "@/components/app/wallet/TxStep";
import { useTx } from "@/components/app/wallet/useTx";
import { token } from "@/lib/format";
import { AmountField, parseAmount } from "./AmountField";
import type { OwnerPosition } from "./useOwnerPosition";

export function RedeemPanel({ owner, position, onDone, className = "" }: { owner: Address; position: OwnerPosition; onDone: () => void; className?: string }) {
  const [input, setInput] = useState("");
  const redeem = useTx();
  const write = useWriteContract();
  const shares = parseAmount(input, position.shareDecimals);
  const preview = useReadContract({
    address: position.vault,
    abi: vaultAbi,
    functionName: "previewRedeem",
    args: shares ? [shares] : undefined,
    query: { enabled: Boolean(shares) },
  });
  const problem = shares !== null && shares > position.maxRedeem ? "More than you can redeem (maxRedeem)." : null;

  async function run() {
    if (!shares || problem) return;
    const done = await redeem.send(() =>
      write.mutateAsync({ address: position.vault, abi: vaultAbi, functionName: "redeem", args: [shares, owner, owner] }),
    );
    onDone();
    if (done) setInput("");
  }

  return (
    <Panel
      eyebrow="Redeem"
      title={`rCAP in, ${position.capSymbol} out`}
      description="Burn rCAP for its share of the vault, including everything compounded so far. One transaction."
      className={className}
    >
      <div className="flex flex-col gap-[16px]">
        <AmountField
          label={`Shares · redeemable ${token(position.maxRedeem, position.shareDecimals, 4)} rCAP`}
          unit="rCAP"
          value={input}
          onChange={setInput}
          onMax={() => setInput(formatUnits(position.maxRedeem, position.shareDecimals))}
          disabled={redeem.busy || position.maxRedeem === 0n}
          hint={
            problem ??
            (shares && preview.data !== undefined ? `You receive ≈ ${token(preview.data, position.capDecimals, 4)} ${position.capSymbol}` : undefined)
          }
        />
        <ol>
          <TxStep index={1} label="Redeem from the vault" state={redeem.state} />
        </ol>
        <ActionButton
          size="large"
          tone="secondary"
          label={redeem.busy ? "Working…" : "Redeem"}
          hoverLabel={redeem.busy ? "Working…" : "1 transaction"}
          disabled={redeem.busy || !shares || Boolean(problem)}
          onClick={() => void run()}
          className="self-start"
        />
      </div>
    </Panel>
  );
}
