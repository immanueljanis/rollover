"use client";

import { useMemo, type ReactNode } from "react";
import { formatUnits } from "viem";
import { epochAt, priceAt, secondsUntilReset } from "@rollover/core";
import { createVaultReader, EXPLORER, type VaultLog, type VaultSnapshot } from "@/lib/chain";
import { getJson, type EpochRecord, type QuoteResponse, type Rejection } from "@/lib/gateway";
import { useEnsNames, useNow, usePoll, type Polled } from "@/lib/hooks";
import { rateHistory, type Flow } from "@/lib/rate";
import { ago, clockTime, countdown, shortAddress, signedPct, token, units, usd } from "@/lib/format";
import { CapacityChart, EPOCH_SLOTS, Key, PriceChart, RateChart, type RatePlotPoint } from "./charts";

const VAULT = process.env.NEXT_PUBLIC_VAULT ?? "";

export interface DashboardData {
  readonly configured: boolean;
  readonly chain: Polled<VaultSnapshot>;
  readonly quote: Polled<QuoteResponse>;
  readonly metrics: Polled<{ epochs: EpochRecord[] }>;
  readonly rejections: Polled<{ rejections: Rejection[] }>;
}

/** Polls the vault every 6 s (about one Sepolia block) and the gateway every 2 s for the quote, 5 s for the rest. */
export function Dashboard() {
  const readChain = useMemo(() => (VAULT ? createVaultReader(VAULT) : null), []);
  const chain = usePoll(readChain, 6_000);
  const gatewayUrl = chain.data?.target.gatewayUrl;
  const gateway = useMemo(
    () =>
      gatewayUrl
        ? {
            quote: () => getJson<QuoteResponse>(gatewayUrl, "/quote"),
            metrics: () => getJson<{ epochs: EpochRecord[] }>(gatewayUrl, "/metrics"),
            rejections: () => getJson<{ rejections: Rejection[] }>(gatewayUrl, "/rejections"),
          }
        : null,
    [gatewayUrl],
  );
  const quote = usePoll(gateway?.quote ?? null, 2_000);
  const metrics = usePoll(gateway?.metrics ?? null, 5_000);
  const rejections = usePoll(gateway?.rejections ?? null, 5_000);
  return <DashboardView data={{ configured: Boolean(VAULT), chain, quote, metrics, rejections }} />;
}

type RateFlow = Flow & { readonly log: VaultLog };

/** Unix time of a log; estimated from the block gap at 12 s per block when the RPC omits `blockTimestamp`. */
function logTime(log: VaultLog, snap: VaultSnapshot): number {
  return log.blockTimestamp !== undefined && log.blockTimestamp !== null
    ? Number(log.blockTimestamp)
    : snap.block.timestamp - Number(snap.block.number - log.blockNumber) * 12;
}

function derive(snap: VaultSnapshot) {
  const { info, state, logs } = snap;
  const flows = logs.flatMap((log): RateFlow[] => {
    if (log.eventName === "Deposit") return [{ kind: "deposit", assets: log.args.assets, shares: log.args.shares, log }];
    if (log.eventName === "Withdraw") return [{ kind: "withdraw", assets: log.args.assets, shares: log.args.shares, log }];
    if (log.eventName === "Compounded") return [{ kind: "compound", assets: log.args.capOut, shares: 0n, log }];
    return [];
  });
  const history = rateHistory(
    flows,
    { assets: state.totalAssets, supply: state.totalSupply },
    10n ** BigInt(info.decimals),
    info.decimals - info.assetDecimals,
  );
  const toRate = (rate: bigint) => Number(formatUnits(rate, info.assetDecimals));
  const firstIndex = history.findIndex((point) => point.flow.kind === "deposit");
  const first = history[firstIndex];
  const compounds = history.slice(Math.max(firstIndex, 0)).filter((point) => point.flow.kind === "compound");
  const ratePoints: RatePlotPoint[] = first
    ? [
        { time: logTime(first.flow.log, snap), rate: toRate(first.rate), note: "First deposit" },
        ...compounds.map((point) => ({
          time: logTime(point.flow.log, snap),
          rate: toRate(point.rate),
          note: `Compound added ${token(point.flow.assets, info.assetDecimals, 4)} ${info.assetSymbol}`,
        })),
      ]
    : [];
  const rate = toRate(state.rate);
  return {
    rate,
    change: first ? rate / toRate(first.rate) - 1 : null,
    ratePoints,
    compounds: compounds.slice(-6).reverse(),
    sales: logs.filter((log) => log.eventName === "SaleSettled").slice(-8).reverse(),
  };
}

export function DashboardView({ data }: { data: DashboardData }) {
  const snap = data.chain.data;
  const derived = useMemo(() => (snap ? derive(snap) : null), [snap]);
  const gatewayUrl = snap ? snap.target.gatewayUrl : undefined;
  const epochs = data.metrics.data?.epochs ?? [];
  const ownerMisses = data.metrics.data ? epochs.reduce((sum, e) => sum + e.ownerMisses, 0) : null;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1440px] flex-col">
      <Header snap={snap} gatewayUrl={gatewayUrl ?? null} metrics={data.metrics} />
      <DrainBar snap={snap} />

      {!data.configured && (
        <Notice tone="critical">
          No vault configured. Set <code className="font-mono">NEXT_PUBLIC_VAULT</code> to the vault&apos;s ENS name or address.
        </Notice>
      )}
      {data.chain.error && (
        <Notice tone={snap ? "muted" : "critical"}>
          {snap ? "Sepolia read failed; showing the last good block." : "Cannot read the vault on Sepolia."} Retrying every 6 s.{" "}
          <span className="text-faint">{data.chain.error.split("\n")[0]}</span>
        </Notice>
      )}

      <Ledger snap={snap} rate={derived?.rate} change={derived?.change ?? null} ownerMisses={ownerMisses} gatewayUrl={gatewayUrl ?? null} gatewayOffline={Boolean(data.metrics.error)} />

      <main className="grid gap-4 p-4 sm:p-6 lg:grid-cols-12">
        <Panel
          className="lg:col-span-8"
          title="Where each epoch's capacity went"
          description={`Owner use, units sold and units expired for the last ${EPOCH_SLOTS} epochs. The hatched bar beside each is what would have expired with no sales.`}
        >
          <GatewayGate url={gatewayUrl} polled={data.metrics} what="per-epoch metrics">
            {epochs.length === 0 ? (
              <Empty>No epochs booked yet. Bars appear once the agent opens its first sell window.</Empty>
            ) : (
              <>
                <CapacityChart epochs={epochs} currentEpoch={snap?.state.epoch} />
                <Utilization epochs={epochs.slice(-EPOCH_SLOTS)} />
              </>
            )}
          </GatewayGate>
        </Panel>

        <Panel className="lg:col-span-4" title="Live quote" description="The price decays toward the owners' floor as the reset nears, so a unit sells before it expires.">
          <GatewayGate url={gatewayUrl} polled={data.quote} what="the quote">
            {data.quote.data && snap && <QuoteView quote={data.quote.data} epochLength={snap.info.epochLength} />}
          </GatewayGate>
        </Panel>

        <Panel
          className="lg:col-span-7 lg:row-span-2"
          title={`${snap?.info.symbol ?? "rCAP"} exchange rate`}
          description={`${snap?.info.assetSymbol ?? "CAP"} behind one ${snap?.info.symbol ?? "rCAP"}. It steps up each time sales revenue is swapped into ${snap?.info.assetSymbol ?? "CAP"} through Uniswap v4.`}
        >
          {!snap || !derived ? (
            <Loading>Reading the vault on Sepolia…</Loading>
          ) : derived.ratePoints.length === 0 ? (
            <Empty>No deposits yet. The rate starts at 1.000000 with the first deposit and rises with each compound.</Empty>
          ) : (
            <>
              <RateChart points={derived.ratePoints} now={snap.block.timestamp} />
              <CompoundTable snap={snap} compounds={derived.compounds} />
            </>
          )}
        </Panel>

        <Panel
          className="lg:col-span-5"
          title="Rejected agent actions"
          description="Agent transactions the vault reverted for breaking the owners' policy. They are mined on purpose, so each one is on the explorer."
        >
          <GatewayGate url={gatewayUrl} polled={data.rejections} what="the rejected-actions log">
            <Rejections rejections={data.rejections.data?.rejections ?? []} />
          </GatewayGate>
        </Panel>

        <Panel className="lg:col-span-5" title="Recent sales" description="Per-request payments from buyer agents, settled into the vault as SaleSettled.">
          {!snap || !derived ? <Loading>Reading the vault on Sepolia…</Loading> : <Sales snap={snap} sales={derived.sales} />}
        </Panel>
      </main>

      <Footer snap={snap} gatewayUrl={gatewayUrl ?? null} />
    </div>
  );
}

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden className="shrink-0">
      <path d="M18.5 11a7.5 7.5 0 1 1-2.2-5.3" className="fill-none stroke-sold" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M17.6 2.4v3.9h-3.9" className="fill-none stroke-sold" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="11" cy="11" r="2.4" className="fill-brass" />
    </svg>
  );
}

function Dot({ tone }: { tone: "good" | "bad" | "idle" }) {
  const color = tone === "good" ? "bg-sold" : tone === "bad" ? "bg-critical" : "bg-faint";
  return <span aria-hidden className={`size-2 rounded-full ${color} ${tone === "good" ? "pulse" : ""}`} />;
}

function Pill({ tone, children }: { tone: "good" | "bad" | "idle"; children: ReactNode }) {
  return (
    <span className="inline-flex h-7 items-center gap-2 rounded-full border border-line px-3 text-[12px] text-muted">
      <Dot tone={tone} />
      {children}
    </span>
  );
}

function Header({ snap, gatewayUrl, metrics }: { snap?: VaultSnapshot; gatewayUrl: string | null; metrics: Polled<unknown> }) {
  const gateway = !snap
    ? { tone: "idle" as const, label: "Gateway: resolving" }
    : !gatewayUrl
      ? { tone: "bad" as const, label: "Gateway: no URL" }
      : metrics.error
        ? { tone: "bad" as const, label: "Gateway offline" }
        : metrics.data
          ? { tone: "good" as const, label: "Gateway live" }
          : { tone: "idle" as const, label: "Gateway: connecting" };
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 pt-5 pb-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Logo />
        <span className="text-[16px] font-semibold tracking-tight">Rollover</span>
        <span aria-hidden className="text-line">/</span>
        {snap ? (
          <a
            href={`${EXPLORER}/address/${snap.target.address}`}
            target="_blank"
            rel="noreferrer"
            className="group flex min-w-0 items-baseline gap-2 rounded-sm outline-offset-4"
          >
            <span className="truncate text-[15px] text-ink group-hover:underline">{snap.target.ensName ?? snap.info.name}</span>
            <span className="font-mono text-[12px] text-faint">{shortAddress(snap.target.address)}</span>
          </a>
        ) : (
          <span className="skeleton h-4 w-40" />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={snap ? "good" : "idle"}>
          Sepolia{snap && <span className="font-mono tabular-nums text-faint">#{units(snap.block.number)}</span>}
        </Pill>
        <Pill tone={gateway.tone}>{gateway.label}</Pill>
      </div>
    </header>
  );
}

/** A hairline across the page that drains over each epoch; unused capacity expires when it empties. */
function DrainBar({ snap }: { snap?: VaultSnapshot }) {
  const now = useNow();
  const length = snap?.info.epochLength ?? 0;
  const left = snap && now ? secondsUntilReset({ genesis: snap.info.genesis, length }, now / 1_000) : 0;
  const fraction = length ? left / length : 0;
  return (
    <div className="h-[3px] w-full bg-line" role="presentation">
      <div
        className={`drain h-full origin-left ${fraction < 0.15 ? "bg-expired" : "bg-sold"}`}
        style={{ transform: `scaleX(${fraction})` }}
      />
    </div>
  );
}

function Cell({ label, children, sub }: { label: ReactNode; children: ReactNode; sub: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 bg-bg px-4 py-4 sm:px-6 sm:py-5">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="font-mono text-[22px] leading-tight tabular-nums text-ink sm:text-[24px]">{children}</div>
      <div className="text-[12px] leading-snug text-muted">{sub}</div>
    </div>
  );
}

function EpochCell({ snap }: { snap?: VaultSnapshot }) {
  const now = useNow();
  if (!snap || !now) return <Cell label="Epoch" sub="Unused capacity expires at reset"><span className="skeleton h-7 w-20" /></Cell>;
  const clock = { genesis: snap.info.genesis, length: snap.info.epochLength };
  const t = now / 1_000;
  const left = secondsUntilReset(clock, t);
  return (
    <Cell label={<>Epoch <span className="font-mono tabular-nums text-ink">{units(epochAt(clock, t))}</span> resets in</>} sub={`${snap.info.epochLength}s epochs; unused capacity expires at reset`}>
      <span className={left <= 10 ? "text-expired-ink" : undefined}>{countdown(left)}</span>
    </Cell>
  );
}

function Ledger({
  snap,
  rate,
  change,
  ownerMisses,
  gatewayUrl,
  gatewayOffline,
}: {
  snap?: VaultSnapshot;
  rate?: number;
  change: number | null;
  ownerMisses: number | null;
  gatewayUrl: string | null;
  gatewayOffline: boolean;
}) {
  const info = snap?.info;
  const state = snap?.state;
  const skeleton = <span className="skeleton h-7 w-28" />;
  return (
    <section aria-label="Vault summary" className="grid grid-cols-1 gap-px border-y border-line bg-line sm:grid-cols-2 sm:[&>*:last-child]:col-span-2 lg:grid-cols-5 lg:[&>*:last-child]:col-span-1">
      <Cell
        label={`1 ${info?.symbol ?? "rCAP"} is worth`}
        sub={
          change === null ? (
            "Change appears after the first deposit"
          ) : (
            <><span className={change > 0 ? "text-sold-ink" : "text-ink"}>{signedPct(change, 3)}</span> since the first deposit</>
          )
        }
      >
        {rate !== undefined && info ? <>{rate.toFixed(6)} <span className="text-[14px] text-muted">{info.assetSymbol}</span></> : skeleton}
      </Cell>

      <EpochCell snap={snap} />

      <Cell
        label={state ? <>Capacity, epoch <span className="font-mono tabular-nums">{units(state.epoch)}</span> on chain</> : "Capacity this epoch"}
        sub={
          !state ? "Units the vault's CAP grants per epoch" : state.window.opened ? (
            <>{units(state.window.reserve)} reserved for owners · {units(state.window.sellable)} for sale · {units(state.window.sold)} sold</>
          ) : (
            "No sell window opened for this epoch"
          )
        }
      >
        {state ? <>{units(state.window.opened ? state.window.capacity : state.capacity)} <span className="text-[14px] text-muted">units</span></> : skeleton}
      </Cell>

      <Cell
        label="Vault holds"
        sub={state ? `Owner policy: at least ${state.policy.minReserveBps / 100}% reserved, floor ${usd(state.policy.floorPerUnit)} per unit` : "Owner policy loads from the vault"}
      >
        {state && info ? <>{token(state.totalAssets, info.assetDecimals)} <span className="text-[14px] text-muted">{info.assetSymbol}</span></> : skeleton}
      </Cell>

      <Cell
        label="Owner misses"
        sub={
          ownerMisses === null
            ? gatewayOffline
              ? "Gateway offline; the count comes from its metrics"
              : gatewayUrl
                ? "Waiting for gateway metrics"
                : "Needs the gateway's metrics"
            : ownerMisses === 0
              ? "Every owner request inside allowance was served"
              : "Owner requests inside allowance were refused"
        }
      >
        {ownerMisses === null ? (
          <span className="text-faint">–</span>
        ) : (
          <span className={`inline-flex items-center gap-2 ${ownerMisses > 0 ? "text-critical" : "text-ink"}`}>
            <span aria-hidden className={`size-2.5 rounded-full ${ownerMisses > 0 ? "bg-critical" : "bg-sold"}`} />
            {units(ownerMisses)}
          </span>
        )}
      </Cell>
    </section>
  );
}

function Panel({ title, description, className, children }: { title: string; description: string; className?: string; children: ReactNode }) {
  return (
    <section className={`flex min-w-0 flex-col rounded-xl border border-line bg-panel p-4 sm:p-5 ${className ?? ""}`}>
      <header className="mb-4">
        <h2 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h2>
        <p className="mt-1 max-w-[68ch] text-[13px] leading-relaxed text-muted text-pretty">{description}</p>
      </header>
      {children}
    </section>
  );
}

function Notice({ tone, children }: { tone: "critical" | "muted"; children: ReactNode }) {
  return (
    <div
      role={tone === "critical" ? "alert" : "status"}
      className={`mx-4 mt-4 rounded-lg border px-4 py-3 text-[13px] sm:mx-6 ${tone === "critical" ? "border-critical/40 bg-critical/10 text-ink" : "border-line text-muted"}`}
    >
      {children}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-40 flex-1 items-center justify-center rounded-lg border border-dashed border-line px-6 py-10 text-center text-[13px] leading-relaxed text-muted text-pretty">
      <p className="max-w-[46ch]">{children}</p>
    </div>
  );
}

function Loading({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-40 flex-1 flex-col justify-center gap-3" role="status">
      <span className="skeleton h-3 w-2/3" />
      <span className="skeleton h-3 w-1/2" />
      <span className="text-[12px] text-faint">{children}</span>
    </div>
  );
}

/**
 * Shows gateway data, or why it is missing: the vault is still resolving (`url` undefined), no URL from ENS or
 * env, offline before any answer, or offline after an answer (then the last data stays, marked stale).
 */
function GatewayGate({
  url,
  polled,
  what,
  children,
}: {
  url: string | null | undefined;
  polled: Polled<unknown>;
  what: string;
  children: ReactNode;
}) {
  if (url === undefined) return <Loading>Resolving the vault and its gateway…</Loading>;
  if (!url) {
    return (
      <Empty>
        No gateway URL. Set the vault ENS name&apos;s <code className="font-mono text-ink">url</code> record, or{" "}
        <code className="font-mono text-ink">NEXT_PUBLIC_GATEWAY_URL</code> for local development.
      </Empty>
    );
  }
  if (!polled.data) {
    return polled.error ? (
      <Empty>
        <span className="mb-2 flex items-center justify-center gap-2 font-medium text-ink"><Dot tone="bad" /> Gateway offline</span>
        Cannot load {what} from <span className="font-mono text-ink">{url}</span>. On-chain panels still update. Retrying.
      </Empty>
    ) : (
      <Loading>Loading {what}…</Loading>
    );
  }
  return (
    <>
      {polled.error && (
        <p className="mb-3 flex items-center gap-2 text-[12px] text-muted" role="status">
          <Dot tone="bad" /> Gateway offline; showing data from {polled.at ? clockTime(polled.at / 1_000) : "earlier"}.
        </p>
      )}
      <div className={`flex flex-1 flex-col ${polled.error ? "opacity-60" : ""}`}>{children}</div>
    </>
  );
}

function Utilization({ epochs }: { epochs: readonly EpochRecord[] }) {
  const closed = epochs.filter((e) => e.closed);
  if (closed.length === 0) return null;
  const sum = (pick: (e: EpochRecord) => number) => closed.reduce((total, e) => total + pick(e), 0);
  const capacity = sum((e) => e.capacity);
  const owner = sum((e) => e.ownerUsed);
  const sold = sum((e) => e.sold);
  const revenue = sum((e) => e.revenue);
  const share = (value: number) => (capacity ? value / capacity : 0);
  const gain = share(owner + sold) - share(owner);
  const pct = (value: number) => `${Math.round(value * 100)}%`;

  return (
    <div className="mt-5 grid gap-5 border-t border-line pt-5 md:grid-cols-[auto_1fr] md:items-center md:gap-8">
      <div>
        <div className="font-mono text-[28px] leading-none tabular-nums text-sold-ink">+{(gain * 100).toFixed(1)} pts</div>
        <div className="mt-2 max-w-[30ch] text-[12px] leading-snug text-muted">
          utilization gain over the no-sale baseline, across {closed.length} closed {closed.length === 1 ? "epoch" : "epochs"}
        </div>
      </div>
      <div className="grid gap-3 text-[12px]">
        <Meter label="With Rollover" value={pct(share(owner + sold))}>
          <span className="bg-owner" style={{ width: pct(share(owner)) }} />
          <span className="bg-sold" style={{ width: pct(share(sold)) }} />
        </Meter>
        <Meter label="No-sale baseline" value={pct(share(owner))}>
          <span className="bg-owner" style={{ width: pct(share(owner)) }} />
          <span className="hatch flex-1" />
        </Meter>
        <p className="text-muted">
          <span className="font-mono tabular-nums text-ink">{units(sold)}</span> units sold that would have expired, for{" "}
          <span className="font-mono tabular-nums text-ink">{usd(revenue)}</span> of revenue.
        </p>
      </div>
    </div>
  );
}

function Meter({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr_3rem] items-center gap-3">
      <span className="text-muted">{label}</span>
      <span className="flex h-2.5 gap-[2px] overflow-hidden rounded-[3px] bg-line [&>span]:h-full">{children}</span>
      <span className="text-right font-mono tabular-nums text-ink">{value}</span>
    </div>
  );
}

function QuoteView({ quote, epochLength }: { quote: QuoteResponse; epochLength: number }) {
  const elapsed = quote.now - quote.epochStart;
  const price = quote.quote.pricePerUnit;
  const fromCore = priceAt(quote.curve, elapsed, epochLength);
  const discount = 1 - price / quote.curve.listPrice;
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[30px] leading-none tabular-nums text-brass">{usd(price)}</div>
          <div className="mt-2 text-[12px] text-muted">
            per unit, <span className="text-ink">{Math.round(discount * 100)}%</span> under list
          </div>
        </div>
        <div className="text-right text-[12px] leading-relaxed text-muted">
          Epoch <span className="font-mono tabular-nums text-ink">{units(quote.quote.epoch)}</span>
          <br />
          quoted at <span className="font-mono tabular-nums text-ink">{Math.max(0, Math.floor(elapsed))}s</span>
        </div>
      </div>
      <div className="mt-4 flex flex-1 flex-col">
        <PriceChart curve={quote.curve} epochLength={epochLength} elapsed={elapsed} price={price} epoch={quote.quote.epoch} />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
        <Key swatch="bg-brass" label="Quote path" />
        <Key swatch="border border-dashed border-muted" label="List" />
        <Key swatch="border border-dashed border-expired" label="Owners' floor" />
      </div>
      <p className="mt-3 text-[12px] text-muted">
        {fromCore === price ? (
          <>Core <code className="font-mono text-ink">priceAt</code> gives the same {usd(fromCore)} at this second.</>
        ) : (
          <span className="text-critical">Core priceAt gives {usd(fromCore)}, the gateway quoted {usd(price)}.</span>
        )}
      </p>
    </div>
  );
}

function TxLink({ hash }: { hash: string }) {
  return (
    <a
      href={`${EXPLORER}/tx/${hash}`}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-[12px] text-muted underline decoration-line underline-offset-4 hover:text-ink hover:decoration-muted"
    >
      {hash.slice(0, 8)}…{hash.slice(-4)}
      <span className="sr-only"> (opens Etherscan)</span>
    </a>
  );
}

const TABLE = "w-full whitespace-nowrap text-left text-[13px] [&_td]:px-2 [&_th]:px-2 [&_td:first-child]:pl-0 [&_th:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:last-child]:pr-0 [&_td]:py-2.5 [&_th]:pb-2 [&_th]:text-[12px] [&_th]:font-normal [&_th]:text-faint [&_tbody_tr]:border-t [&_tbody_tr]:border-line";

function CompoundTable({ snap, compounds }: { snap: VaultSnapshot; compounds: ReturnType<typeof derive>["compounds"] }) {
  const { info } = snap;
  if (compounds.length === 0) {
    return <p className="mt-4 text-[13px] text-muted">No compounds yet. The first one lifts the rate above 1.000000.</p>;
  }
  return (
    <div className="mt-5 overflow-x-auto">
      <table className={TABLE}>
        <thead>
          <tr>
            <th>Time</th>
            <th className="text-right">Revenue</th>
            <th className="text-right">Fee</th>
            <th className="text-right">{info.assetSymbol} bought</th>
            <th className="text-right">Rate after</th>
            <th className="text-right">Tx</th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {compounds.map(({ flow, rate }) => {
            const args = flow.log.eventName === "Compounded" ? flow.log.args : null;
            return (
              <tr key={`${flow.log.transactionHash}-${flow.log.logIndex}`}>
                <td className="text-muted">{clockTime(logTime(flow.log, snap))}</td>
                <td className="text-right">{args ? usd(args.revenue) : "–"}</td>
                <td className="text-right text-muted">{args ? usd(args.fee) : "–"}</td>
                <td className="text-right">+{token(flow.assets, info.assetDecimals, 4)}</td>
                <td className="text-right">{Number(formatUnits(rate, info.assetDecimals)).toFixed(6)}</td>
                <td className="text-right"><TxLink hash={flow.log.transactionHash} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const REASONS: Record<string, string> = {
  OverReserve: "Window would sell into the owners' minimum reserve",
  BelowFloor: "Price under the owners' floor",
};

function Rejections({ rejections }: { rejections: readonly Rejection[] }) {
  const now = useNow() / 1_000;
  if (rejections.length === 0) {
    return <Empty>No rejected actions. If the agent tries to break the owners&apos; policy, the vault reverts and the transaction is listed here.</Empty>;
  }
  return (
    <ul className="flex flex-col">
      {[...rejections].sort((a, b) => b.at - a.at).map((r) => {
        const at = r.at > 1e12 ? r.at / 1_000 : r.at;
        return (
          <li key={r.hash} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-line py-3 first:border-t-0 first:pt-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-expired/50 bg-expired/15 px-2 py-0.5 font-mono text-[12px] text-ink">{r.reason}</span>
              <span className="text-[12px] text-muted">epoch <span className="font-mono tabular-nums text-ink">{units(r.epoch)}</span></span>
            </span>
            <TxLink hash={r.hash} />
            <span className="text-[13px] text-muted">{REASONS[r.reason] ?? "Reverted by the vault"}</span>
            <span className="text-right font-mono text-[12px] text-faint">{now ? ago(at, now) : ""}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Sales({ snap, sales }: { snap: VaultSnapshot; sales: ReturnType<typeof derive>["sales"] }) {
  const buyers = sales.flatMap((log) => (log.eventName === "SaleSettled" ? [log.args.buyer] : []));
  const names = useEnsNames(buyers);
  const now = useNow() / 1_000;
  if (sales.length === 0) {
    return <Empty>No sales yet. Buyer agents pay per request with a signed USDC authorization; each settled batch appears here.</Empty>;
  }
  return (
    <div className="overflow-x-auto">
      <table className={TABLE}>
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
        <tbody className="font-mono tabular-nums">
          {sales.map((log) => {
            if (log.eventName !== "SaleSettled") return null;
            const { buyer, epoch, units: sold, amount } = log.args;
            const name = names[buyer];
            return (
              <tr key={`${log.transactionHash}-${log.logIndex}`}>
                <td className="whitespace-nowrap text-muted">{now ? ago(logTime(log, snap), now) : clockTime(logTime(log, snap))}</td>
                <td className="whitespace-nowrap">
                  <a href={`${EXPLORER}/address/${buyer}`} target="_blank" rel="noreferrer" className="hover:underline">
                    {name ? <span className="font-sans text-ink">{name}</span> : shortAddress(buyer)}
                  </a>
                </td>
                <td className="text-right text-muted">{units(epoch)}</td>
                <td className="text-right">{units(sold)}</td>
                <td className="text-right">{usd(amount)}</td>
                <td className="text-right"><TxLink hash={log.transactionHash} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Footer({ snap, gatewayUrl }: { snap?: VaultSnapshot; gatewayUrl: string | null }) {
  const link = "underline decoration-line underline-offset-4 hover:text-ink";
  return (
    <footer className="mt-auto flex flex-wrap gap-x-6 gap-y-2 border-t border-line px-4 py-5 text-[12px] text-faint sm:px-6">
      <span>Ethereum Sepolia</span>
      {snap && (
        <>
          <a className={link} href={`${EXPLORER}/address/${snap.target.address}`} target="_blank" rel="noreferrer">
            Vault {shortAddress(snap.target.address)}
          </a>
          <a className={link} href={`${EXPLORER}/address/${snap.info.asset}`} target="_blank" rel="noreferrer">
            {snap.info.assetSymbol} {shortAddress(snap.info.asset)}
          </a>
          <a className={link} href={`${EXPLORER}/address/${snap.info.usdc}`} target="_blank" rel="noreferrer">
            USDC {shortAddress(snap.info.usdc)}
          </a>
        </>
      )}
      {gatewayUrl && <span>Gateway <span className="font-mono">{gatewayUrl}</span></span>}
    </footer>
  );
}
