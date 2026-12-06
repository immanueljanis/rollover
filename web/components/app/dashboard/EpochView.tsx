"use client";

import Link from "next/link";
import { useMemo } from "react";
import { epochStart } from "@rollover/core";
import type { VaultSnapshot } from "@/lib/chain";
import { buyersOf, clockSeconds, deriveVault, logKey, logTime, type SaleLog, type WindowLog } from "@/lib/derive";
import { units, usd } from "@/lib/format";
import type { EpochRecord } from "@/lib/gateway";
import { useEnsNames } from "@/lib/hooks";
import { useChain, useEpochMetrics } from "@/lib/live";
import { AddressName } from "../ui/AddressName";
import { Badge } from "../ui/Badge";
import { ChartKey } from "../ui/charts/ChartKey";
import { EmptyState, Loading, Skeleton } from "../ui/EmptyState";
import { Panel, PanelEyebrow } from "../ui/Panel";
import { Stat } from "../ui/Stat";
import { Table } from "../ui/Table";
import { TxLink } from "../ui/TxLink";
import { StaleNote } from "./GatewayGate";

export function EpochView({ epoch: raw }: { epoch: string }) {
  const epoch = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(epoch)) {
    return (
      <EmptyState title="That is not an epoch" action={<BackLink />}>
        Epochs are whole numbers counted from the vault&apos;s genesis, for example /epoch/120.
      </EmptyState>
    );
  }
  return <EpochDetail epoch={epoch} />;
}

function BackLink() {
  return (
    <Link href="/dashboard" className="arche-mono app-link text-[12px]">
      ← Dashboard
    </Link>
  );
}

function EpochDetail({ epoch }: { epoch: number }) {
  const metrics = useEpochMetrics(epoch);
  const chain = useChain();
  const snap = chain.data;
  const derived = useMemo(() => (snap ? deriveVault(snap) : null), [snap]);
  const windowLog = derived?.windows.find((log) => Number(log.args.epoch) === epoch);
  const sales = useMemo(() => derived?.sales.filter((log) => Number(log.args.epoch) === epoch) ?? [], [derived, epoch]);
  const lookup = metrics.data;
  const record = lookup?.status === "tracked" ? lookup.record : null;
  const blockEpoch = snap?.state.epoch;
  const phase = record?.closed ? "closed" : blockEpoch === undefined ? null : epoch < blockEpoch ? "closed" : epoch === blockEpoch ? "live" : "upcoming";

  return (
    <div className="flex flex-col gap-[16px]">
      <div className="mb-[8px] flex flex-wrap items-end justify-between gap-x-[24px] gap-y-[16px]">
        <div className="min-w-0">
          <div className="flex items-center gap-[16px]">
            <BackLink />
            <PanelEyebrow text="Epoch detail" />
          </div>
          <h1 className="mt-[12px] flex flex-wrap items-baseline gap-x-[18px] gap-y-[8px] font-serif text-[72px] leading-[64px] tracking-[-1px] phone:text-[44px] phone:leading-[44px]">
            Epoch <span className="arche-mono app-num text-[56px] font-medium phone:text-[36px]">{units(epoch)}</span>
            {phase && <Badge tone={phase === "live" ? "live" : phase === "upcoming" ? "accent" : "neutral"}>{phase}</Badge>}
          </h1>
          <p className="arche-mono mt-[12px] text-[12px] text-app-muted">
            {snap ? <EpochWindow snap={snap} epoch={epoch} /> : <Skeleton className="h-[12px] w-[240px]" />}
          </p>
        </div>
        <nav aria-label="Neighbouring epochs" className="arche-mono flex items-center gap-[8px] text-[12px]">
          {epoch > 0 && (
            <Link href={`/epoch/${epoch - 1}`} className="app-focus border border-dashed border-arche-line px-[12px] py-[8px] hover:text-arche-accent">
              ← {units(epoch - 1)}
            </Link>
          )}
          <Link href={`/epoch/${epoch + 1}`} className="app-focus border border-dashed border-arche-line px-[12px] py-[8px] hover:text-arche-accent">
            {units(epoch + 1)} →
          </Link>
        </nav>
      </div>

      {!lookup ? (
        metrics.error ? (
          <EmptyState tone="alert" title="Gateway offline">
            Cannot load this epoch&apos;s metrics: <span className="text-black">{metrics.error}</span>. On-chain data below still loads.
          </EmptyState>
        ) : (
          <Loading label="Loading the epoch from the gateway…" />
        )
      ) : !record ? (
        <EmptyState title="Not tracked by the gateway">
          The gateway keeps the last 60 epochs in memory and starts empty after a restart, so it has no books for epoch {units(epoch)}.
          {phase === "upcoming" ? " This epoch has not started yet; its window opens one epoch ahead." : " On-chain events for it are still shown below."}
        </EmptyState>
      ) : (
        <>
          {metrics.error && <StaleNote error={metrics.error} at={metrics.at} />}
          <EpochBooks record={record} />
        </>
      )}

      <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
        <Panel className="lg:col-span-5" eyebrow="On chain" title="WindowOpened" description="The sell window the agent opened for this epoch, as the vault recorded it.">
          {!snap ? <Loading label="Reading vault events on Sepolia…" /> : <WindowFacts snap={snap} log={windowLog} />}
        </Panel>
        <Panel className="lg:col-span-7" eyebrow="Sales in this epoch" title={`${units(sales.length)} settled ${sales.length === 1 ? "payment" : "payments"}`}>
          {!snap ? <Loading label="Reading vault events on Sepolia…" /> : <EpochSales snap={snap} sales={sales} />}
        </Panel>
      </div>
    </div>
  );
}

function EpochWindow({ snap, epoch }: { snap: VaultSnapshot; epoch: number }) {
  const clock = { genesis: snap.info.genesis, length: snap.info.epochLength };
  const start = epochStart(clock, epoch);
  return (
    <>
      Runs {clockSeconds(start)} to {clockSeconds(start + clock.length)} ({snap.info.epochLength}s) · chain is on epoch{" "}
      <span className="app-num text-black">{units(snap.state.epoch)}</span> at block {units(snap.block.number)}
    </>
  );
}

function EpochBooks({ record }: { record: EpochRecord }) {
  const unclaimed = record.closed ? 0 : Math.max(0, record.capacity - record.ownerUsed - record.sold - record.expired);
  const pct = (value: number) => (record.capacity ? `${(value / record.capacity) * 100}%` : "0%");
  const forecastGap = record.forecast - record.ownerUsed;
  return (
    <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
      <Panel
        className="lg:col-span-8"
        eyebrow="Where the capacity went"
        title={`${units(record.capacity)} units this epoch`}
        description="The agent reserved a share for owners and listed the rest. The marker shows the reserve line."
      >
        <div className="relative mt-[8px]">
          <div className="flex h-[44px] w-full overflow-hidden bg-app-wash">
            <span className="h-full bg-app-owner" style={{ width: pct(record.ownerUsed) }} title="Owner used" />
            <span className="h-full bg-app-sold" style={{ width: pct(record.sold) }} title="Sold" />
            <span className="h-full bg-app-expired" style={{ width: pct(record.expired) }} title="Expired" />
            {unclaimed > 0 && <span className="h-full border border-dashed border-black/40" style={{ width: pct(unclaimed) }} title="Unclaimed" />}
          </div>
          <span aria-hidden className="absolute -top-[6px] -bottom-[6px] w-0 border-l-2 border-dashed border-black" style={{ left: pct(record.reserve) }} />
          <span className="arche-mono absolute -top-[24px] -translate-x-1/2 text-[11px] whitespace-nowrap" style={{ left: pct(record.reserve) }}>
            reserve {units(record.reserve)}
          </span>
        </div>
        <div className="mt-[14px] flex flex-wrap gap-x-[18px] gap-y-[6px]">
          <ChartKey swatch="owner" label="Owner used" value={units(record.ownerUsed)} />
          <ChartKey swatch="sold" label="Sold" value={units(record.sold)} />
          {record.closed ? <ChartKey swatch="expired" label="Expired" value={units(record.expired)} /> : <ChartKey swatch="open" label="Unclaimed" value={units(unclaimed)} />}
          <ChartKey swatch="baseline" label="No-sale baseline" value={`${units(record.baselineExpired)} lost`} />
        </div>
        <div className="mt-[24px] grid grid-cols-2 gap-x-[24px] gap-y-[20px] border-t border-dashed border-arche-line pt-[20px] sm:grid-cols-4">
          <Stat label="Reserve" value={units(record.reserve)} unit="units" />
          <Stat label="Sellable" value={units(record.sellable)} unit="units" />
          <Stat label="Sold" value={units(record.sold)} unit="units" tone="accent" />
          <Stat label="Expired" value={record.closed ? units(record.expired) : "—"} unit={record.closed ? "units" : undefined} tone="expired" sub={record.closed ? undefined : "Counted at close"} />
          <Stat label="Revenue" value={usd(record.revenue)} />
          <Stat label="Sell-through" value={`${Math.round(record.sellThrough * 100)}%`} sub="sold / sellable" />
          <Stat label="Owner misses" value={units(record.ownerMisses)} tone={record.ownerMisses > 0 ? "alert" : "default"} />
          <Stat label="Baseline expired" value={units(record.baselineExpired)} unit="units" sub="with no sales" />
        </div>
      </Panel>

      <Panel className="lg:col-span-4" eyebrow="Forecast vs actual" title={forecastGap >= 0 ? "Forecast covered the owners" : "Owners beat the forecast"}>
        <div className="flex flex-col gap-[14px]">
          <ForecastBar label="Forecast (P90)" value={record.forecast} max={Math.max(record.forecast, record.ownerUsed, record.reserve, 1)} tone="bg-arche-accent/35" />
          <ForecastBar label="Owner used" value={record.ownerUsed} max={Math.max(record.forecast, record.ownerUsed, record.reserve, 1)} tone="bg-app-owner" />
          <ForecastBar label="Reserved" value={record.reserve} max={Math.max(record.forecast, record.ownerUsed, record.reserve, 1)} tone="bg-arche-accent" />
        </div>
        <p className="arche-mono mt-[18px] text-[12px] leading-[18px] text-app-muted">
          {forecastGap >= 0
            ? `The agent's P90 forecast was ${units(forecastGap)} units above what owners used${record.closed ? "" : " so far"}.`
            : `Owners used ${units(-forecastGap)} units more than the forecast; the reserve still served them.`}{" "}
          {record.ownerMisses === 0 ? "No owner request was refused." : `${units(record.ownerMisses)} owner requests were refused.`}
        </p>
      </Panel>
    </div>
  );
}

function ForecastBar({ label, value, max, tone }: { label: string; value: number; max: number; tone: string }) {
  return (
    <div className="arche-mono grid grid-cols-[104px_1fr_40px] items-center gap-[10px] text-[12px]">
      <span className="text-app-muted">{label}</span>
      <span className="h-[10px] bg-app-wash">
        <span className={`block h-full ${tone}`} style={{ width: `${(value / max) * 100}%` }} />
      </span>
      <span className="app-num text-right">{units(value)}</span>
    </div>
  );
}

function WindowFacts({ snap, log }: { snap: VaultSnapshot; log?: WindowLog }) {
  if (!log) {
    return (
      <EmptyState title="No window on chain">
        The vault has no WindowOpened event for this epoch in the scanned range. The agent opens each window one epoch ahead.
      </EmptyState>
    );
  }
  const { capacity, reserve, sellable, startPrice } = log.args;
  return (
    <div className="flex flex-col gap-[18px]">
      <div className="grid grid-cols-2 gap-[18px]">
        <Stat label="Capacity" value={units(capacity)} unit="units" />
        <Stat label="Start price" value={usd(startPrice)} tone="accent" unit="/unit" />
        <Stat label="Reserve" value={units(reserve)} unit="units" />
        <Stat label="Sellable" value={units(sellable)} unit="units" />
      </div>
      <p className="arche-mono flex flex-wrap items-center gap-x-[12px] gap-y-[6px] border-t border-dashed border-arche-line pt-[14px] text-[12px] text-app-muted">
        Opened at {clockSeconds(logTime(log, snap))} in block <span className="app-num text-black">{units(log.blockNumber)}</span>
        <TxLink hash={log.transactionHash} label="View transaction" />
      </p>
    </div>
  );
}

function EpochSales({ snap, sales }: { snap: VaultSnapshot; sales: readonly SaleLog[] }) {
  const names = useEnsNames(buyersOf(sales));
  if (sales.length === 0) {
    return <EmptyState title="No sales settled">No buyer payment for this epoch reached the vault.</EmptyState>;
  }
  return (
    <Table>
      <thead>
        <tr>
          <th>Time</th>
          <th>Buyer</th>
          <th className="text-right">Units</th>
          <th className="text-right">Paid</th>
          <th className="text-right">Per unit</th>
          <th className="text-right">Tx</th>
        </tr>
      </thead>
      <tbody>
        {[...sales].reverse().map((log) => {
          const { buyer, units: sold, amount } = log.args;
          return (
            <tr key={logKey(log)}>
              <td className="text-app-muted">{clockSeconds(logTime(log, snap))}</td>
              <td>
                <AddressName address={buyer} name={names[buyer] ?? null} className="text-black" />
              </td>
              <td className="text-right">{units(sold)}</td>
              <td className="text-right">{usd(amount)}</td>
              <td className="text-right text-app-muted">{sold > 0n ? usd(amount / sold) : "–"}</td>
              <td className="text-right">
                <TxLink hash={log.transactionHash} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
