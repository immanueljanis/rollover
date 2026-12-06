"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { isAddress } from "viem";
import type { VaultSnapshot } from "@/lib/chain";
import { clockSeconds, deriveVault, logKey, logTime, toSeconds, type DerivedVault } from "@/lib/derive";
import { ago, shortAddress, token, units, usd } from "@/lib/format";
import type { Rejection } from "@/lib/gateway";
import { useNow } from "@/lib/hooks";
import { useAgentLog, useChain, useHealth, useRejections, type AgentLog } from "@/lib/live";
import { AddressName } from "../ui/AddressName";
import { Badge, reasonText, type BadgeTone } from "../ui/Badge";
import { EmptyState, Loading } from "../ui/EmptyState";
import { Panel, PanelEyebrow } from "../ui/Panel";
import { Stat } from "../ui/Stat";
import { TxLink } from "../ui/TxLink";
import { classifyLog } from "./agentKinds";
import { Banner } from "./GatewayGate";

type Source = "agent" | "vault" | "gateway";
type Filter = "all" | "decisions" | "chain" | "rejections" | "settlements";

interface Item {
  readonly id: string;
  readonly at: number;
  readonly epoch: number | null;
  readonly source: Source;
  readonly group: Exclude<Filter, "all">;
  readonly label: string;
  readonly tone: BadgeTone;
  readonly title: string;
  readonly detail?: string;
  readonly hash: string | null;
}

const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "decisions", label: "Agent decisions" },
  { id: "chain", label: "On chain" },
  { id: "rejections", label: "Rejections" },
  { id: "settlements", label: "Settlements" },
];

const SOURCE_LABEL: Record<Source, string> = { agent: "agent log", vault: "vault event", gateway: "gateway" };
const LIMIT = 160;

function buildTimeline(log: AgentLog | undefined, rejections: readonly Rejection[] | undefined, snap: VaultSnapshot | undefined, derived: DerivedVault | null): Item[] {
  const items: Item[] = [];
  log?.log.forEach((entry, i) => {
    const kind = classifyLog(entry.message);
    items.push({
      id: `log-${entry.at}-${i}`,
      at: toSeconds(entry.at),
      epoch: entry.epoch,
      source: "agent",
      group: kind.kind === "reject" ? "rejections" : "decisions",
      label: kind.label,
      tone: kind.tone,
      title: kind.window
        ? `Planned epoch ${units(entry.epoch)}: reserve ${units(kind.window.reserve)}, sell ${units(kind.window.sellable)} from ${usd(kind.window.start)}`
        : kind.text,
      hash: kind.hash,
    });
  });
  log?.settled.forEach((batch, i) => {
    items.push({
      id: `settled-${batch.hash}-${i}`,
      at: toSeconds(batch.at),
      epoch: null,
      source: "gateway",
      group: "settlements",
      label: "Settled",
      tone: "accent",
      title: `Settled ${units(batch.sales)} buyer ${batch.sales === 1 ? "payment" : "payments"} into the vault`,
      detail: "One transaction pulls each signed USDC authorization; the agent pays the gas.",
      hash: batch.hash,
    });
  });
  rejections?.forEach((r, i) => {
    items.push({
      id: `reject-${r.hash ?? r.reason}-${i}`,
      at: toSeconds(r.at),
      epoch: r.epoch,
      source: "vault",
      group: "rejections",
      label: r.reason,
      tone: "alert",
      title: `Vault reverted the agent: ${reasonText(r.reason).toLowerCase()}`,
      detail: "The policy lives in the contract, so the agent cannot break it even if it tries.",
      hash: r.hash ?? null,
    });
  });
  if (snap && derived) {
    derived.windows.slice(-30).forEach((w) => {
      items.push({
        id: `window-${logKey(w)}`,
        at: logTime(w, snap),
        epoch: Number(w.args.epoch),
        source: "vault",
        group: "chain",
        label: "WindowOpened",
        tone: "solid",
        title: `Window for epoch ${units(w.args.epoch)} confirmed on chain`,
        detail: `capacity ${units(w.args.capacity)} · reserve ${units(w.args.reserve)} · sellable ${units(w.args.sellable)} · start ${usd(w.args.startPrice)}`,
        hash: w.transactionHash,
      });
    });
    derived.compounds.slice(-20).forEach((c) => {
      items.push({
        id: `compound-${logKey(c.log)}`,
        at: c.time,
        epoch: null,
        source: "vault",
        group: "chain",
        label: "Compounded",
        tone: "accent",
        title: `Swapped ${c.revenue !== null ? usd(c.revenue) : "revenue"} into +${token(c.capOut, snap.info.assetDecimals, 4)} ${snap.info.assetSymbol}`,
        detail: `${snap.info.symbol} rate after: ${c.rate.toFixed(6)} ${snap.info.assetSymbol}`,
        hash: c.log.transactionHash,
      });
    });
  }
  return items.sort((a, b) => b.at - a.at).slice(0, LIMIT);
}

export function AgentView() {
  const agentLog = useAgentLog();
  const rejections = useRejections();
  const health = useHealth();
  const chain = useChain();
  const [filter, setFilter] = useState<Filter>("all");
  const snap = chain.data;
  const derived = useMemo(() => (snap ? deriveVault(snap) : null), [snap]);
  const timeline = useMemo(
    () => buildTimeline(agentLog.data, rejections.data?.rejections, snap, derived),
    [agentLog.data, rejections.data, snap, derived],
  );
  const shown = filter === "all" ? timeline : timeline.filter((item) => item.group === filter);
  const settledSales = agentLog.data?.settled.reduce((sum, batch) => sum + batch.sales, 0) ?? null;
  const agentAddress = health.data?.agent && isAddress(health.data.agent) ? health.data.agent : null;
  const loading = !agentLog.data && !agentLog.error && !snap;

  return (
    <div className="flex flex-col gap-[16px]">
      <div className="mb-[8px] flex flex-wrap items-end justify-between gap-x-[24px] gap-y-[16px]">
        <div className="min-w-0">
          <PanelEyebrow text="Agent activity" />
          <h1 className="mt-[12px] font-serif text-[64px] leading-[60px] tracking-[-1px] phone:text-[40px] phone:leading-[40px]">
            Every decision, on the record.
          </h1>
          <p className="arche-mono mt-[14px] max-w-[70ch] text-[13px] leading-[20px] text-app-muted">
            Each epoch the planning agent forecasts owner use, reserves it, lists the rest, settles buyer payments and compounds revenue. The vault
            enforces the owners&apos; policy, so a bad decision is reverted on chain instead of trusted.
          </p>
        </div>
        <div className="arche-mono flex flex-col items-end gap-[4px] text-right text-[12px] text-app-muted phone:items-start phone:text-left">
          {agentAddress ? <AddressName address={agentAddress} className="text-[14px] text-black" /> : <span className="text-[14px] text-black">agent.rollover.eth</span>}
          <span>
            {health.data ? `${units(health.data.queued)} payments queued · gateway epoch ${units(health.data.epoch)}` : health.error ? "Gateway offline" : "Connecting to the gateway…"}
          </span>
        </div>
      </div>

      {agentLog.error && (
        <Banner tone={agentLog.data ? "muted" : "alert"}>
          {agentLog.data ? "Agent log is stale: " : "Cannot load the agent log: "}
          {agentLog.error}. On-chain events below still update every block.
        </Banner>
      )}

      <section aria-label="Agent totals" className="grid grid-cols-2 gap-[16px] md:grid-cols-5">
        <TotalTile eyebrow="Windows" value={derived ? units(derived.windows.length) : "—"} sub="opened on chain" />
        <TotalTile eyebrow="Compounds" value={derived ? units(derived.compounds.length) : "—"} sub="revenue swaps" />
        <TotalTile eyebrow="Settled" value={settledSales === null ? "—" : units(settledSales)} sub="buyer payments" />
        <TotalTile eyebrow="Rejected" value={rejections.data ? units(rejections.data.rejections.length) : "—"} sub="reverted by the vault" tone="alert" />
        <TotalTile eyebrow="Dropped" value={agentLog.data ? units(agentLog.data.dropped.length) : "—"} sub="payments not settled" tone="expired" />
      </section>

      <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
        <Panel
          className="lg:col-span-8"
          eyebrow="Timeline"
          title="Newest first"
          aside={
            <div role="group" aria-label="Filter the timeline" className="flex flex-wrap gap-[6px]">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={`arche-mono app-focus h-[28px] cursor-pointer border px-[10px] text-[11px] transition-colors ${
                    filter === f.id ? "border-arche-accent bg-arche-accent text-white" : "border-dashed border-arche-line hover:text-arche-accent"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          }
        >
          {loading ? (
            <Loading label="Reading the agent log and vault events…" />
          ) : shown.length === 0 ? (
            <EmptyState title="Nothing here yet">
              The gateway keeps the agent log in memory, so it starts empty after a restart. Entries appear as the agent opens windows and settles sales.
            </EmptyState>
          ) : (
            <Timeline items={shown} />
          )}
        </Panel>

        <div className="flex flex-col gap-[16px] lg:col-span-4">
          <Panel eyebrow="How it decides" title="One loop per epoch">
            <ol className="flex flex-col">
              {LOOP.map((step, i) => (
                <li key={step.title} className="grid grid-cols-[28px_1fr] gap-x-[10px] border-t border-dashed border-arche-line py-[12px] first:border-t-0 first:pt-0">
                  <span className="arche-mono app-num text-[12px] text-arche-accent">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <span className="block font-serif text-[22px] leading-[24px]">{step.title}</span>
                    <span className="arche-mono mt-[4px] block text-[12px] leading-[18px] text-app-muted">{step.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel eyebrow="Dropped payments" description="Signed payments the gateway could not settle. Buyers are never charged for these.">
            <DroppedList dropped={agentLog.data?.dropped} />
          </Panel>
        </div>
      </div>
    </div>
  );
}

const LOOP = [
  { title: "Forecast", text: "P90 of each owner's recent use, or their full allowance with no history." },
  { title: "Reserve", text: "Opens the next window with that reserve, never under the owners' minimum." },
  { title: "Sell", text: "Lists the rest to buyer agents at a price that decays to the floor before reset." },
  { title: "Settle", text: "Batches signed USDC authorizations into the vault; the agent pays gas." },
  { title: "Compound", text: "Swaps revenue into CAP on Uniswap v4, so every rCAP is worth more." },
] as const;

function TotalTile({ eyebrow, value, sub, tone = "default" }: { eyebrow: string; value: string; sub: string; tone?: "default" | "alert" | "expired" }) {
  return (
    <Panel eyebrow={eyebrow} className="p-[18px]! [&>header]:mb-[10px]!">
      <Stat label={sub} value={value} size="lg" tone={value === "—" || value === "0" ? "default" : tone} />
    </Panel>
  );
}

function Timeline({ items }: { items: readonly Item[] }) {
  const now = useNow() / 1_000;
  return (
    <ol className="relative flex flex-col">
      <span aria-hidden className="absolute top-[6px] bottom-[6px] left-[99px] border-l border-dashed border-arche-line phone:left-[5px]" />
      {items.map((item) => (
        <li key={item.id} className="relative grid grid-cols-[88px_24px_1fr] items-start gap-x-[0px] py-[10px] phone:grid-cols-[16px_1fr]">
          <span className="arche-mono app-num pt-[2px] text-[11px] leading-[16px] text-app-muted phone:hidden">
            {clockSeconds(item.at)}
            <br />
            <span className="text-app-faint">{now ? ago(item.at, now) : ""}</span>
          </span>
          <span aria-hidden className="flex justify-center pt-[5px] phone:justify-start">
            <span className={`size-[9px] border ${item.source === "vault" ? "border-arche-accent bg-arche-accent" : item.source === "agent" ? "border-arche-accent bg-arche-bg" : "border-black bg-black"}`} />
          </span>
          <div className="min-w-0 pl-[8px]">
            <div className="flex flex-wrap items-center gap-[8px]">
              <Badge tone={item.tone}>{item.label}</Badge>
              {item.epoch !== null && (
                <Link href={`/epoch/${item.epoch}`} className="arche-mono app-link text-[11px] text-app-muted">
                  epoch {units(item.epoch)}
                </Link>
              )}
              <span className="arche-mono text-[11px] text-app-faint">{SOURCE_LABEL[item.source]}</span>
              <span className="arche-mono hidden text-[11px] text-app-faint phone:inline">{now ? ago(item.at, now) : ""}</span>
            </div>
            <p className="arche-mono mt-[6px] text-[13px] leading-[19px] break-words text-black">{item.title}</p>
            {(item.detail || item.hash) && (
              <p className="arche-mono mt-[4px] flex flex-wrap items-center gap-x-[12px] text-[12px] leading-[18px] text-app-muted">
                {item.detail && <span>{item.detail}</span>}
                {item.hash && <TxLink hash={item.hash} />}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

function DroppedList({ dropped }: { dropped?: AgentLog["dropped"] }) {
  if (!dropped) return <Loading label="Waiting for the agent log…" className="min-h-[80px]!" />;
  if (dropped.length === 0) {
    return <p className="arche-mono text-[12px] text-app-muted">None. Every accepted payment settled.</p>;
  }
  return (
    <ul className="flex flex-col">
      {[...dropped].reverse().slice(0, 8).map((d, i) => (
        <li key={`${d.nonce}-${i}`} className="border-t border-dashed border-arche-line py-[10px] first:border-t-0 first:pt-0">
          <span className="arche-mono block text-[12px] text-black">{shortAddress(d.nonce)}</span>
          <span className="arche-mono block text-[12px] leading-[18px] text-app-expired-ink">{d.reason}</span>
        </li>
      ))}
    </ul>
  );
}
