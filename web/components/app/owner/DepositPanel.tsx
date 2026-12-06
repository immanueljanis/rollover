"use client";

import { vaultAbi } from "@rollover/core";
import { useState } from "react";
import { erc20Abi, formatUnits, type Address } from "viem";
import { useWriteContract } from "wagmi";
import { Panel } from "@/components/app/ui/Panel";
import { ActionButton } from "@/components/app/wallet/ActionButton";
import { TxStep } from "@/components/app/wallet/TxStep";
import { useTx } from "@/components/app/wallet/useTx";
import { token } from "@/lib/format";
import { AmountField, parseAmount } from "./AmountField";
import type { OwnerPosition } from "./useOwnerPosition";

export function DepositPanel({ owner, position, onDone, className = "" }: { owner: Address; position: OwnerPosition; onDone: () => void; className?: string }) {
  const [input, setInput] = useState("");
  const approve = useTx();
  const deposit = useTx();
  const write = useWriteContract();
  const amount = parseAmount(input, position.capDecimals);
  const needsApproval = amount !== null && position.allowance < amount;
  const busy = approve.busy || deposit.busy;
  const problem =
    position.capBalance === 0n
      ? "You hold no CAP."
      : amount === null || amount === 0n
        ? null
        : amount > position.capBalance
          ? "More than your CAP balance."
          : null;

  async function run() {
    if (amount === null || amount === 0n || problem) return;
    approve.reset();
    deposit.reset();
    if (position.allowance < amount) {
      const ok = await approve.send(() =>
        write.mutateAsync({ address: position.cap, abi: erc20Abi, functionName: "approve", args: [position.vault, amount] }),
      );
      if (!ok) return;
    }
    const done = await deposit.send(() =>
      write.mutateAsync({ address: position.vault, abi: vaultAbi, functionName: "deposit", args: [amount, owner] }),
    );
    onDone();
    if (done) setInput("");
  }

  return (
    <Panel
      eyebrow="Deposit"
      title={`${position.capSymbol} in, rCAP out`}
      description="Two transactions: approve the vault to pull your CAP, then deposit. Needs a little Sepolia ETH for gas."
      className={className}
    >
      <div className="flex flex-col gap-[16px]">
        <AmountField
          label={`Amount · balance ${token(position.capBalance, position.capDecimals, 4)} ${position.capSymbol}`}
          unit={position.capSymbol}
          value={input}
          onChange={setInput}
          onMax={() => setInput(formatUnits(position.capBalance, position.capDecimals))}
          disabled={busy || position.capBalance === 0n}
          hint={problem ?? undefined}
        />
        <ol>
          <TxStep
            index={1}
            label={`Approve ${position.capSymbol}`}
            state={approve.state}
            skipped={amount !== null && amount > 0n && !needsApproval ? "Your allowance already covers this amount." : undefined}
          />
          <TxStep index={2} label="Deposit into the vault" state={deposit.state} />
        </ol>
        <ActionButton
          size="large"
          label={busy ? "Working…" : needsApproval ? "Approve & deposit" : "Deposit"}
          hoverLabel={busy ? "Working…" : needsApproval ? "2 transactions" : "1 transaction"}
          disabled={busy || amount === null || amount === 0n || Boolean(problem)}
          onClick={() => void run()}
          className="self-start"
        />
      </div>
    </Panel>
  );
}
