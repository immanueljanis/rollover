"use client";

import { startPrice, vaultAbi } from "@rollover/core";
import { useReadContract } from "wagmi";
import { Badge } from "@/components/app/ui/Badge";
import { Loading } from "@/components/app/ui/EmptyState";
import { Panel } from "@/components/app/ui/Panel";
import { Stat } from "@/components/app/ui/Stat";
import { countdown, units, usd } from "@/lib/format";
import { PriceChart } from "@/components/app/ui/charts/PriceChart";
import type { useLiveQuote } from "./useLiveQuote";

export function QuotePanel({ quote, className = "" }: { quote: ReturnType<typeof useLiveQuote>; className?: string }) {
  const { response, live, epochLength, error } = quote;
  const sale = useReadContract({
    address: response?.quote.payTo,
    abi: vaultAbi,
    functionName: "windowOf",
    args: live ? [BigInt(live.epoch)] : undefined,
    query: { enabled: Boolean(response && live), refetchInterval: 6_000 },
  });
  const left = sale.data?.opened ? sale.data.sellable - sale.data.sold : null;

  return (
    <Panel
      eyebrow="Live quote · 1 request = 1 unit"
      title="The price falls as the reset nears"
      description="Unused capacity expires at every reset, so the agent sells it cheaper the closer the epoch gets to its end. This is the exact curve the gateway prices with."
      aside={live ? <Badge tone="live">Epoch {live.epoch}</Badge> : undefined}
      className={className}
    >
      {response && live && epochLength ? (
        <div className="flex flex-col gap-[20px]">
          <div className="grid grid-cols-4 gap-[16px] phone:grid-cols-2">
            <Stat label="Price now" value={usd(live.price)} size="lg" sub="USDC per unit" className="col-span-2" />
            <Stat label="Resets in" value={countdown(live.left)} sub={`${epochLength} s epochs`} />
            <Stat
              label="Units for sale"
              value={left === null ? "–" : units(left)}
              sub={sale.data?.opened ? `of ${units(sale.data.sellable)} this epoch` : "window not open yet"}
            />
          </div>
          <PriceChart curve={response.curve} epochLength={epochLength} elapsed={live.elapsed} price={live.price} epoch={live.epoch} />
          <p className="arche-mono text-[12px] leading-[18px] text-app-muted">
            List {usd(response.curve.listPrice)} · start {usd(startPrice(response.curve))} · floor{" "}
            {usd(response.curve.floor)} set by the owners, enforced by the vault.
          </p>
        </div>
      ) : error ? (
        <p role="alert" className="arche-mono text-[13px] leading-[20px] text-app-alert">
          Gateway quote unavailable: {error}. Retrying every 2 s.
        </p>
      ) : (
        <Loading label="Reading the quote from the gateway…" />
      )}
    </Panel>
  );
}
