import type { ReactNode } from "react";
import { Eyebrow } from "@/components/arche/primitives/Eyebrow";
import { Square } from "@/components/arche/primitives/Square";
import { signedPct, units } from "@/lib/format";
import type { utilization } from "@/lib/derive";

export type HeroNumbersProps = {
  util: ReturnType<typeof utilization> | null;
  ownerMisses: number | null;
  trackedEpochs: number;
  rate: number | null;
  change: number | null;
  symbols: { share: string; asset: string };
  gatewayDown: boolean;
};

export function HeroNumbers({ util, ownerMisses, trackedEpochs, rate, change, symbols, gatewayDown }: HeroNumbersProps) {
  const pct = (value: number) => `${Math.round(value * 100)}%`;
  const hasUtil = util !== null && util.epochs > 0;
  return (
    <section aria-label="The three numbers" className="relative grid grid-cols-1 bg-arche-accent text-white min-[1100px]:grid-cols-3">
      <Square tone="white" className="pointer-events-none" />
      <Figure
        index="01"
        label="Utilization gain"
        value={hasUtil ? `+${(util.gain * 100).toFixed(1)}` : "—"}
        unit={hasUtil ? "pts" : undefined}
        caption="Capacity that used to expire is now sold."
        sub={
          hasUtil
            ? `${pct(util.withRollover)} used with Rollover vs ${pct(util.baseline)} with no sales, over ${util.epochs} closed ${util.epochs === 1 ? "epoch" : "epochs"}`
            : gatewayDown
              ? "Gateway offline; this figure comes from its metrics"
              : "Appears once the first epoch closes"
        }
      >
        {hasUtil && (
          <div className="mt-[18px] grid gap-[6px]">
            <Meter label="Rollover" owner={util.baseline} sold={util.gain} />
            <Meter label="Baseline" owner={util.baseline} sold={0} />
          </div>
        )}
      </Figure>
      <Figure
        index="02"
        label="Owner misses"
        value={ownerMisses === null ? "—" : units(ownerMisses)}
        caption={ownerMisses === null || ownerMisses === 0 ? "Owners always get their share." : "Owner requests were refused."}
        sub={
          ownerMisses === null
            ? gatewayDown
              ? "Gateway offline; this figure comes from its metrics"
              : "Waiting for gateway metrics"
            : `Owner requests inside allowance refused, across ${trackedEpochs} tracked ${trackedEpochs === 1 ? "epoch" : "epochs"}`
        }
        alert={ownerMisses !== null && ownerMisses > 0}
      />
      <Figure
        index="03"
        label={`${symbols.share} rate`}
        value={change === null ? "—" : signedPct(change, 2)}
        caption="Revenue compounds into the vault as yield."
        sub={rate === null ? "Reading the vault on Sepolia…" : `1 ${symbols.share} = ${rate.toFixed(6)} ${symbols.asset} since the first deposit`}
      />
    </section>
  );
}

function Figure({
  index,
  label,
  value,
  unit,
  caption,
  sub,
  alert,
  children,
}: {
  index: string;
  label: string;
  value: string;
  unit?: string;
  caption: string;
  sub: string;
  alert?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="relative flex min-w-0 flex-col border-dashed border-white/40 px-[28px] pt-[26px] pb-[30px] not-first:border-t phone:px-[18px] min-[1100px]:not-first:border-t-0 min-[1100px]:not-first:border-l">
      <Eyebrow text={`${index} / ${label}`} tone="white" mode="static" phoneFade={false} textClassName="text-[13px]! text-white/85" />
      <p className="arche-mono app-num mt-[22px] flex items-baseline gap-[10px] text-[64px] leading-[60px] font-medium min-[1100px]:text-[72px] min-[1100px]:leading-[68px] min-[1440px]:text-[104px] min-[1440px]:leading-[92px]">
        {value}
        {unit && <span className="text-[18px] leading-none font-normal tracking-normal text-white/70">{unit}</span>}
        {alert && <span className="arche-mono ml-[6px] border border-white px-[6px] py-[3px] text-[11px] leading-none tracking-normal">ALERT</span>}
      </p>
      <p className="mt-[16px] font-serif text-[28px] leading-[30px] text-balance min-[1100px]:max-[1439px]:text-[22px] min-[1100px]:max-[1439px]:leading-[24px]">{caption}</p>
      <p className="arche-mono mt-[10px] text-[12px] leading-[18px] text-pretty text-white/75">{sub}</p>
      {children}
    </div>
  );
}

function Meter({ label, owner, sold }: { label: string; owner: number; sold: number }) {
  return (
    <div className="arche-mono grid grid-cols-[72px_1fr_44px] items-center gap-[10px] text-[11px]">
      <span className="text-white/75">{label}</span>
      <span className="flex h-[8px] overflow-hidden bg-white/15">
        <span className="h-full bg-white/45" style={{ width: `${owner * 100}%` }} />
        <span className="h-full bg-white" style={{ width: `${sold * 100}%` }} />
      </span>
      <span className="app-num text-right">{Math.round((owner + sold) * 100)}%</span>
    </div>
  );
}
