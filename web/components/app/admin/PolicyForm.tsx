"use client";

import { vaultAbi } from "@rollover/core";
import { useState } from "react";
import { parseEventLogs, type Address } from "viem";
import { useReadContract, useReadContracts, useWriteContract } from "wagmi";
import { Skeleton } from "@/components/app/ui/EmptyState";
import { Panel } from "@/components/app/ui/Panel";
import { Stat } from "@/components/app/ui/Stat";
import { ActionButton } from "@/components/app/wallet/ActionButton";
import { TxStep } from "@/components/app/wallet/TxStep";
import { useTx } from "@/components/app/wallet/useTx";
import { units, usd } from "@/lib/format";

const MAX_BPS = 10_000;
const LIST_PRICE = 10_000;
const UINT128_MAX = 2n ** 128n - 1n;

function parseInteger(text: string): bigint | null {
  return /^\d+$/.test(text.trim()) ? BigInt(text.trim()) : null;
}

function pct(bps: number): string {
  return `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 2)}%`;
}

export function PolicyForm({ vault, className = "" }: { vault: Address; className?: string }) {
  const epoch = useReadContract({ address: vault, abi: vaultAbi, functionName: "currentEpoch", query: { refetchInterval: 12_000 } });
  const current = epoch.data;
  const policies = useReadContracts({
    allowFailure: false,
    contracts:
      current !== undefined
        ? ([
            { address: vault, abi: vaultAbi, functionName: "policyAt", args: [current] },
            { address: vault, abi: vaultAbi, functionName: "policyAt", args: [current + 2n] },
            { address: vault, abi: vaultAbi, functionName: "scheduledPolicyEpoch" },
          ] as const)
        : [],
    query: { enabled: current !== undefined, refetchInterval: 12_000 },
  });
  const [reserveInput, setReserveInput] = useState("");
  const [floorInput, setFloorInput] = useState("");
  const tx = useTx();
  const write = useWriteContract();

  const loaded = policies.data?.length === 3 ? policies.data : null;
  const active = loaded?.[0];
  const upcoming = loaded?.[1];
  const scheduledFrom = loaded && current !== undefined && loaded[2] > current ? loaded[2] : null;
  const reserve = parseInteger(reserveInput);
  const floor = parseInteger(floorInput);
  const reserveProblem = reserveInput && (reserve === null || reserve > BigInt(MAX_BPS)) ? "Whole basis points, 0 to 10000." : null;
  const floorProblem = floorInput && (floor === null || floor > UINT128_MAX) ? "Whole USDC base units (6 decimals)." : null;
  const valid = reserve !== null && floor !== null && !reserveProblem && !floorProblem;
  const scheduled =
    tx.state.status === "done" ? parseEventLogs({ abi: vaultAbi, logs: tx.state.receipt.logs, eventName: "PolicyScheduled" })[0]?.args : undefined;

  async function submit() {
    if (!valid || reserve === null || floor === null) return;
    const receipt = await tx.send(() =>
      write.mutateAsync({ address: vault, abi: vaultAbi, functionName: "setPolicy", args: [{ minReserveBps: Number(reserve), floorPerUnit: floor }] }),
    );
    if (receipt) void policies.refetch();
  }

  return (
    <Panel
      eyebrow="Owner policy"
      title="Reserve and floor"
      description="setPolicy schedules new rules from the first later epoch without an open window, so a window that is already selling never changes its rules."
      className={className}
    >
      <div className="grid grid-cols-2 gap-[20px] phone:grid-cols-1">
        <Stat
          label={`Active · epoch ${current === undefined ? "–" : units(current)}`}
          value={active ? `${pct(active.minReserveBps)} · ${usd(active.floorPerUnit)}` : <Skeleton className="h-[30px] w-[160px]" />}
          sub="min reserve · floor per unit"
        />
        <Stat
          label={scheduledFrom !== null ? `Scheduled from epoch ${units(scheduledFrom)}` : "Next epochs"}
          tone={scheduledFrom !== null ? "accent" : "default"}
          value={upcoming ? `${pct(upcoming.minReserveBps)} · ${usd(upcoming.floorPerUnit)}` : <Skeleton className="h-[30px] w-[160px]" />}
          sub={scheduledFrom !== null ? "pending schedule" : "same as active"}
        />
      </div>

      <form
        className="mt-[24px] grid grid-cols-2 gap-[16px] phone:grid-cols-1"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="flex flex-col gap-[6px]">
          <span className="arche-mono text-[12px] leading-[18px] text-app-muted">minReserveBps (share of capacity never sold)</span>
          <input
            inputMode="numeric"
            value={reserveInput}
            placeholder={active ? String(active.minReserveBps) : "4000"}
            onChange={(event) => setReserveInput(event.target.value)}
            disabled={tx.busy}
            className="wl-field app-num px-[12px] py-[10px] text-[16px]"
          />
          <span className={`arche-mono text-[12px] leading-[18px] ${reserveProblem ? "text-app-alert" : "text-app-faint"}`}>
            {reserveProblem ?? (reserve !== null ? `= ${pct(Number(reserve))} of each epoch's capacity` : "4000 = 40%")}
          </span>
        </label>
        <label className="flex flex-col gap-[6px]">
          <span className="arche-mono text-[12px] leading-[18px] text-app-muted">floorPerUnit (USDC base units)</span>
          <input
            inputMode="numeric"
            value={floorInput}
            placeholder={active ? active.floorPerUnit.toString() : "5000"}
            onChange={(event) => setFloorInput(event.target.value)}
            disabled={tx.busy}
            className="wl-field app-num px-[12px] py-[10px] text-[16px]"
          />
          <span className={`arche-mono text-[12px] leading-[18px] ${floorProblem ? "text-app-alert" : "text-app-faint"}`}>
            {floorProblem ??
              (floor !== null
                ? `= ${usd(floor)} per unit${floor > BigInt(LIST_PRICE) ? ", above the list price: every sale would happen at the floor" : ""}`
                : "5000 = $0.005")}
          </span>
        </label>
        <ol className="col-span-2 phone:col-span-1">
          <TxStep index={1} label="setPolicy on the vault" state={tx.state} />
        </ol>
        {scheduled && (
          <p role="status" className="arche-mono col-span-2 text-[13px] leading-[20px] text-black phone:col-span-1">
            PolicyScheduled: {pct(scheduled.minReserveBps)} reserve, {usd(scheduled.floorPerUnit)} floor, from epoch {units(scheduled.fromEpoch)}.
          </p>
        )}
        <ActionButton type="submit" size="large" label={tx.busy ? "Working…" : "Schedule policy"} hoverLabel={tx.busy ? "Working…" : "1 transaction"} disabled={tx.busy || !valid} className="col-span-2 justify-self-start phone:col-span-1" />
      </form>
    </Panel>
  );
}
