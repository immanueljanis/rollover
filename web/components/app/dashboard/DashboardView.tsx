"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { priceAt } from "@rollover/core";
import type { VaultSnapshot } from "@/lib/chain";
import { buyersOf, deriveVault, logKey, logTime, toSeconds, utilization, type DerivedVault } from "@/lib/derive";
import { ago, clockTime, token, units, usd } from "@/lib/format";
import type { QuoteResponse, Rejection } from "@/lib/gateway";
import { useEnsNames, useNow } from "@/lib/hooks";
import { useAgentLog, useChain, useHealth, useMetrics, useQuote, useRejections, type AgentLogEntry } from "@/lib/live";
import { Badge, ReasonBadge, reasonText } from "../ui/Badge";
import { CapacityChart } from "../ui/charts/CapacityChart";
import { ChartKey } from "../ui/charts/ChartKey";
import { PriceChart } from "../ui/charts/PriceChart";
import { RateChart } from "../ui/charts/RateChart";
import { Countdown, DrainBar, useEpochTick } from "../ui/Countdown";
import { EmptyState, Loading, Skeleton } from "../ui/EmptyState";
import { Panel, PanelEyebrow } from "../ui/Panel";
import { Stat } from "../ui/Stat";
import { Table } from "../ui/Table";
import { AddressName } from "../ui/AddressName";
import { AddressLink, TxLink } from "../ui/TxLink";
import { Banner, GatewayGate } from "./GatewayGate";
import { HeroNumbers } from "./HeroNumbers";
import { classifyLog } from "./agentKinds";

const SLOTS = 20;
const epochHref = (epoch: number) => `/epoch/${epoch}`;

export function DashboardView() {
  const chain = useChain();
  const metrics = useMetrics();
  const quote = useQuote();
  const rejections = useRejections();
  const agentLog = useAgentLog();
  const health = useHealth();
  const snap = chain.data;
  const derived = useMemo(() => (snap ? deriveVault(snap) : null), [snap]);
  const epochs = useMemo(() => metrics.data?.epochs ?? [], [metrics.data]);
  const util = useMemo(() => (metrics.data ? utilization(epochs.slice(-SLOTS)) : null), [metrics.data, epochs]);
  const ownerMisses = metrics.data ? epochs.reduce((sum, e) => sum + e.ownerMisses, 0) : null;
  const gatewayDown = Boolean(metrics.error && health.error);

  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead snap={snap} />

      {chain.error && (
        <Banner tone={snap ? "muted" : "alert"}>
          {snap ? "Sepolia read failed; showing the last good block." : "Cannot read the vault on Sepolia."} Retrying every 6 s.{" "}
          <span className="text-app-faint">{chain.error.split("\n")[0]}</span>
        </Banner>
      )}
      {gatewayDown && (
        <Banner tone="alert">
          <strong className="font-semibold">Gateway offline.</strong> Per-epoch metrics, the live quote and rejections come from it and
          will return when it answers. On-chain panels (rate, sales, compounds) keep updating. <span className="text-app-faint">{metrics.error}</span>
        </Banner>
      )}

      <HeroNumbers
        util={util}
        ownerMisses={ownerMisses}
        trackedEpochs={epochs.length}
        rate={derived?.rate ?? null}
        change={derived?.change ?? null}
        symbols={{ share: snap?.info.symbol ?? "rCAP", asset: snap?.info.assetSymbol ?? "CAP" }}
        gatewayDown={Boolean(metrics.error)}
      />

      <SummaryRow snap={snap} quote={quote.data} queued={health.data?.queued} />

      <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
        <Panel
          className="lg:col-span-8"
          eyebrow="Capacity per epoch"
          title="Where each epoch's capacity went"
          description={`Owner use, units sold and units expired for the last ${SLOTS} epochs. The hatched bar beside each is what would have expired with no sales. Click an epoch for its detail.`}
        >
          <GatewayGate polled={metrics} what="per-epoch metrics">
            {epochs.length === 0 ? (
              <EmptyState title="No epochs booked yet">
                The gateway keeps its history in memory, so it starts empty after a restart. Bars appear once the agent opens its first sell window.
              </EmptyState>
            ) : (
              <>
                <CapacityChart epochs={epochs} currentEpoch={snap?.state.epoch} slots={SLOTS} epochHref={epochHref} />
                {util && util.epochs > 0 && <UtilizationLine util={util} />}
              </>
            )}
          </GatewayGate>
        </Panel>

        <Panel
          className="lg:col-span-4"
          eyebrow="Live quote"
          title="Price decays to the floor"
          description="A unit that expires in a minute is better sold cheap than not at all."
        >
          <GatewayGate polled={quote} what="the quote">
            {quote.data && snap ? <QuoteView quote={quote.data} epochLength={snap.info.epochLength} /> : <Loading label="Waiting for the vault clock…" />}
          </GatewayGate>
        </Panel>

        <Panel
          className="lg:col-span-7"
          eyebrow={`${snap?.info.symbol ?? "rCAP"} exchange rate`}
          title="Revenue compounds as yield"
          description={`${snap?.info.assetSymbol ?? "CAP"} behind one ${snap?.info.symbol ?? "rCAP"}. It steps up each time sales revenue is swapped into ${snap?.info.assetSymbol ?? "CAP"} through Uniswap v4.`}
        >
          {!snap || !derived ? (
            <Loading label="Reading the vault on Sepolia…" />
          ) : derived.ratePoints.length === 0 ? (
            <EmptyState title="No deposits yet">The rate starts at 1.000000 with the first deposit and rises with each compound.</EmptyState>
          ) : (
            <>
              <RateChart points={derived.ratePoints} now={snap.block.timestamp} />
              <CompoundTable snap={snap} derived={derived} />
            </>
          )}
        </Panel>

        <Panel
          className="lg:col-span-5"
          eyebrow="Rejected agent actions"
          title="The vault says no"
          description="Agent transactions the vault reverted for breaking the owners' policy, mined on purpose so each one is on the explorer."
        >
          <GatewayGate polled={rejections} what="the rejected-actions log">
            <RejectionList rejections={rejections.data?.rejections ?? []} />
          </GatewayGate>
        </Panel>

        <Panel
          className="lg:col-span-7"
          eyebrow="Recent sales"
          title="Buyer agents pay per request"
          description="Signed USDC authorizations settled into the vault as SaleSettled. Buyers are named by their ENS primary name."
        >
          {!snap || !derived ? <Loading label="Reading the vault on Sepolia…" /> : <SalesTable snap={snap} derived={derived} />}
        </Panel>

        <Panel
          className="lg:col-span-5"
          eyebrow="Agent"
          title="Latest decisions"
          aside={
            <Link href="/agent" className="arche-mono app-link text-[12px]">
              Full timeline →
            </Link>
          }
        >
          <GatewayGate polled={agentLog} what="the agent log">
            <AgentTeaser entries={agentLog.data?.log ?? []} />
          </GatewayGate>
        </Panel>
      </div>
    </div>
  );
}

function PageHead({ snap }: { snap?: VaultSnapshot }) {
  return (
    <div className="mb-[8px] flex flex-wrap items-end justify-between gap-x-[24px] gap-y-[16px]">
      <div className="min-w-0">
        <PanelEyebrow text="Live vault dashboard" />
        <h1 className="mt-[12px] font-serif text-[64px] leading-[60px] tracking-[-1px] phone:text-[40px] phone:leading-[40px]">
          Capacity that rolls over.
        </h1>
      </div>
      <div className="arche-mono flex flex-col items-end gap-[4px] text-right text-[12px] text-app-muted phone:items-start phone:text-left">
        {snap ? (
          <>
            <AddressLink address={snap.target.address} className="text-[14px] text-black">
              {snap.target.ensName ?? snap.info.name}
            </AddressLink>
            <span className="app-num">
              Sepolia block {units(snap.block.number)} · epoch {units(snap.state.epoch)} on chain
            </span>
          </>
        ) : (
          <>
            <Skeleton className="h-[16px] w-[160px]" />
            <Skeleton className="h-[12px] w-[220px]" />
          </>
        )}
      </div>
    </div>
  );
}

function Tile({ eyebrow, children }: { eyebrow: string; children: ReactNode }) {
  return (
    <Panel eyebrow={eyebrow} className="p-[20px]! [&>header]:mb-[14px]!">
      {children}
    </Panel>
  );
}

function SummaryRow({ snap, quote, queued }: { snap?: VaultSnapshot; quote?: QuoteResponse; queued?: number }) {
  const info = snap?.info;
  const state = snap?.state;
  const clock = info ? { genesis: info.genesis, length: info.epochLength } : undefined;
  const tick = useEpochTick(clock);
  const w = state?.window;
  const total = w ? Number(w.capacity) : 0;
  const share = (value: bigint) => (total ? `${(Number(value) / total) * 100}%` : "0%");
  return (
    <section aria-label="Vault summary" className="grid grid-cols-1 gap-[16px] sm:grid-cols-2 xl:grid-cols-4">
      <Tile eyebrow="Reset">
        <Stat
          label={tick ? <>Epoch <span className="text-black">{units(tick.epoch)}</span> resets in</> : "Epoch resets in"}
          value={<Countdown clock={clock} />}
          size="lg"
          sub={info ? `${info.epochLength}s epochs; unused capacity expires at reset` : "Reading the vault clock…"}
        />
        <DrainBar clock={clock} className="mt-[14px]" />
      </Tile>
      <Tile eyebrow="This epoch on chain">
        <Stat
          label={state ? <>Block epoch <span className="text-black">{units(state.epoch)}</span> capacity</> : "Capacity this epoch"}
          value={w ? units(w.opened ? w.capacity : state.capacity) : <Skeleton className="h-[36px] w-[96px]" />}
          unit="units"
          size="lg"
          sub={
            !w ? "Units the vault's CAP grants per epoch" : w.opened ? (
              <>
                {units(w.reserve)} reserved · {units(w.sellable)} for sale · {units(w.sold)} sold
              </>
            ) : (
              "No sell window opened for this epoch yet"
            )
          }
        />
        {w?.opened && (
          <div className="mt-[14px] flex h-[6px] overflow-hidden bg-arche-accent/10" aria-hidden>
            <span className="h-full bg-app-owner" style={{ width: share(w.reserve) }} />
            <span className="h-full bg-arche-accent" style={{ width: share(w.sold) }} />
          </div>
        )}
      </Tile>
      <Tile eyebrow="Vault">
        <Stat
          label="CAP deposited by owners"
          value={state && info ? token(state.totalAssets, info.assetDecimals) : <Skeleton className="h-[36px] w-[120px]" />}
          unit={info?.assetSymbol}
          size="lg"
          sub={state ? `Policy: at least ${state.policy.minReserveBps / 100}% reserved, floor ${usd(state.policy.floorPerUnit)}/unit` : "Owner policy loads from the vault"}
        />
      </Tile>
      <Tile eyebrow="Price now">
        <Stat
          label={quote ? <>Quote for epoch <span className="text-black">{units(quote.quote.epoch)}</span></> : "Quote per unit"}
          value={quote ? usd(quote.quote.pricePerUnit) : <Skeleton className="h-[36px] w-[110px]" />}
          unit="USDC/unit"
          size="lg"
          tone="accent"
          sub={
            quote
              ? `${Math.round((1 - quote.quote.pricePerUnit / quote.curve.listPrice) * 100)}% under list · ${queued ?? 0} payments queued to settle`
              : "From the gateway's /quote"
          }
        />
      </Tile>
    </section>
  );
}

function UtilizationLine({ util }: { util: ReturnType<typeof utilization> }) {
  return (
    <p className="arche-mono mt-[16px] border-t border-dashed border-arche-line pt-[14px] text-[12px] leading-[18px] text-app-muted">
      Across {util.epochs} closed epochs: <span className="app-num text-arche-accent">{units(util.sold)}</span> units sold that would have expired,
      for <span className="app-num text-black">{usd(util.revenue)}</span> of revenue. Expired with Rollover{" "}
      <span className="app-num text-black">{units(util.expired)}</span> vs <span className="app-num text-app-expired-ink">{units(util.baselineExpired)}</span> with no sales.
    </p>
  );
}

function QuoteView({ quote, epochLength }: { quote: QuoteResponse; epochLength: number }) {
  const elapsed = quote.now - quote.epochStart;
  const price = quote.quote.pricePerUnit;
  const fromCore = priceAt(quote.curve, elapsed, epochLength);
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-end justify-between gap-[16px]">
        <Stat label="Per unit now" value={usd(price)} tone="accent" size="lg" />
        <div className="arche-mono text-right text-[12px] leading-[18px] text-app-muted">
          Epoch <span className="app-num text-black">{units(quote.quote.epoch)}</span>
          <br />
          quoted at <span className="app-num text-black">{Math.max(0, Math.floor(elapsed))}s</span>
        </div>
      </div>
      <div className="mt-[16px] flex min-w-0 flex-1 flex-col">
        <PriceChart curve={quote.curve} epochLength={epochLength} elapsed={elapsed} price={price} epoch={quote.quote.epoch} />
      </div>
      <div className="mt-[12px] flex flex-wrap gap-x-[16px] gap-y-[6px]">
        <ChartKey swatch="price" label="Quote path" />
        <ChartKey swatch="list" label="List" />
        <ChartKey swatch="floor" label="Owners' floor" />
      </div>
      <p className="arche-mono mt-[10px] text-[11px] leading-[16px] text-app-faint">
        {fromCore === price ? (
          <>Core priceAt gives the same {usd(fromCore)} at this second.</>
        ) : (
          <span className="text-app-alert">
            Core priceAt gives {usd(fromCore)}; the gateway quoted {usd(price)}.
          </span>
        )}
      </p>
    </div>
  );
}

function CompoundTable({ snap, derived }: { snap: VaultSnapshot; derived: DerivedVault }) {
  const rows = derived.compounds.slice(-6).reverse();
  if (rows.length === 0) {
    return <p className="arche-mono mt-[16px] text-[12px] text-app-muted">No compounds yet. The first one lifts the rate above 1.000000.</p>;
  }
  return (
    <div className="mt-[20px]">
      <Table>
        <thead>
          <tr>
            <th>Time</th>
            <th className="text-right">Revenue</th>
            <th className="text-right">Fee</th>
            <th className="text-right">{snap.info.assetSymbol} bought</th>
            <th className="text-right">Rate after</th>
            <th className="text-right">Tx</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={logKey(c.log)}>
              <td className="text-app-muted">{clockTime(c.time)}</td>
              <td className="text-right">{c.revenue !== null ? usd(c.revenue) : "–"}</td>
              <td className="text-right text-app-muted">{c.fee !== null ? usd(c.fee) : "–"}</td>
              <td className="text-right text-arche-accent">+{token(c.capOut, snap.info.assetDecimals, 4)}</td>
              <td className="text-right">{c.rate.toFixed(6)}</td>
              <td className="text-right">
                <TxLink hash={c.log.transactionHash} />
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

function RejectionList({ rejections }: { rejections: readonly Rejection[] }) {
  const now = useNow() / 1_000;
  if (rejections.length === 0) {
    return (
      <EmptyState title="No rejected actions">
        If the agent tries to sell the owners&apos; reserve or price under their floor, the vault reverts and the transaction lands here.
      </EmptyState>
    );
  }
  return (
    <ul className="flex flex-col">
      {[...rejections]
        .sort((a, b) => toSeconds(b.at) - toSeconds(a.at))
        .slice(0, 8)
        .map((r, i) => (
          <li key={`${r.hash ?? r.reason}-${r.at}-${i}`} className="grid grid-cols-[1fr_auto] gap-x-[16px] gap-y-[6px] border-t border-dashed border-arche-line py-[12px] first:border-t-0 first:pt-0">
            <span className="flex flex-wrap items-center gap-[8px]">
              <ReasonBadge reason={r.reason} />
              <Link href={epochHref(r.epoch)} className="arche-mono app-link text-[12px] text-app-muted">
                epoch <span className="app-num text-black">{units(r.epoch)}</span>
              </Link>
            </span>
            {r.hash ? <TxLink hash={r.hash} /> : <span className="arche-mono text-[11px] text-app-faint">not mined</span>}
            <span className="arche-mono text-[12px] text-app-muted">{reasonText(r.reason)}</span>
            <span className="arche-mono text-right text-[11px] text-app-faint">{now ? ago(toSeconds(r.at), now) : ""}</span>
          </li>
        ))}
    </ul>
  );
}

function SalesTable({ snap, derived }: { snap: VaultSnapshot; derived: DerivedVault }) {
  const sales = derived.sales.slice(-8).reverse();
  const names = useEnsNames(buyersOf(sales));
  const now = useNow() / 1_000;
  if (sales.length === 0) {
    return (
      <EmptyState title="No sales yet">
        Buyer agents pay per request with a signed USDC authorization; each settled batch appears here within about 15 seconds.
      </EmptyState>
    );
  }
  return (
    <Table>
      <thead>
        <tr>
          <th>When</th>
          <th>Buyer</th>
          <th className="text-right">Epoch</th>
          <th className="text-right">Units</th>
          <th className="text-right">Paid</th>
          <th className="text-right">Tx</th>
        </tr>
      </thead>
      <tbody>
        {sales.map((log) => {
          const { buyer, epoch, units: sold, amount } = log.args;
          const time = logTime(log, snap);
          return (
            <tr key={logKey(log)}>
              <td className="text-app-muted">{now ? ago(time, now) : clockTime(time)}</td>
              <td>
                <AddressName address={buyer} name={names[buyer] ?? null} className="text-black" />
              </td>
              <td className="text-right">
                <Link href={epochHref(Number(epoch))} className="app-link text-app-muted">
                  {units(epoch)}
                </Link>
              </td>
              <td className="text-right">{units(sold)}</td>
              <td className="text-right">{usd(amount)}</td>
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

function AgentTeaser({ entries }: { entries: readonly AgentLogEntry[] }) {
  const now = useNow() / 1_000;
  const latest = [...entries].sort((a, b) => toSeconds(b.at) - toSeconds(a.at)).slice(0, 6);
  if (latest.length === 0) {
    return <EmptyState title="Agent is warming up">The agent logs each plan, window and settlement here as it acts.</EmptyState>;
  }
  return (
    <ol className="flex flex-col">
      {latest.map((entry, i) => {
        const kind = classifyLog(entry.message);
        return (
          <li key={`${entry.at}-${i}`} className="grid grid-cols-[auto_1fr_auto] items-start gap-x-[12px] border-t border-dashed border-arche-line py-[10px] first:border-t-0 first:pt-0">
            <Badge tone={kind.tone}>{kind.label}</Badge>
            <span className="arche-mono min-w-0 text-[12px] leading-[18px] break-words">
              {kind.text} {kind.hash && <TxLink hash={kind.hash} label="tx" />}
            </span>
            <span className="arche-mono text-[11px] whitespace-nowrap text-app-faint">{now ? ago(toSeconds(entry.at), now) : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}
