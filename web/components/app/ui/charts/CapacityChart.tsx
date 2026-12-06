"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { EpochRecord } from "@/lib/gateway";
import { units, usd } from "@/lib/format";
import { useSize } from "@/lib/hooks";
import { Badge } from "../Badge";
import { ChartKey, niceCeil } from "./ChartKey";

const HEIGHT = 240;
const PAD = { top: 18, right: 4, bottom: 26, left: 40 };

export type CapacityChartProps = {
  epochs: readonly EpochRecord[];
  currentEpoch?: number;
  slots?: number;
  epochHref?: (epoch: number) => string;
};

/**
 * Stacked owner / sold / expired bars per epoch beside a hatched bar of what would have expired with no sales. An
 * open epoch shows its unclaimed rest as a dashed outline; one after `currentEpoch` is the window planned ahead.
 */
export function CapacityChart({ epochs, currentEpoch, slots = 20, epochHref }: CapacityChartProps) {
  const [ref, { width }] = useSize<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const router = useRouter();
  const hatchId = useId();
  const shown = epochs.slice(-slots);
  const focus = (active !== null ? shown[active] : undefined) ?? shown.findLast((e) => e.closed) ?? shown.at(-1);

  const plotWidth = Math.max(0, width - PAD.left - PAD.right);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotWidth / slots;
  const firstSlot = slots - shown.length;
  const max = niceCeil(Math.max(1, ...shown.map((e) => e.capacity)));
  const y = (value: number) => PAD.top + plotHeight - (value / max) * plotHeight;
  const barWidth = Math.min(28, slot * 0.5);
  const ghostWidth = Math.max(3, Math.min(8, slot * 0.16));
  const groupWidth = barWidth + 3 + ghostWidth;
  const groupX = (i: number) => PAD.left + (firstSlot + i) * slot + (slot - groupWidth) / 2;
  const phase = (e: EpochRecord) => (e.closed ? null : currentEpoch !== undefined && e.epoch > currentEpoch ? "next" : "live");

  return (
    <div className="min-w-0">
      <div className="flex min-h-[48px] flex-wrap items-center gap-x-[18px] gap-y-[6px]" aria-live="polite">
        {focus && (
          <span className="flex items-center gap-[8px]">
            {epochHref ? (
              <Link href={epochHref(focus.epoch)} className="arche-mono app-link text-[13px] font-medium">
                Epoch <span className="app-num">{units(focus.epoch)}</span> →
              </Link>
            ) : (
              <span className="arche-mono text-[13px] font-medium">Epoch {units(focus.epoch)}</span>
            )}
            {phase(focus) && <Badge tone={phase(focus) === "live" ? "live" : "accent"}>{phase(focus)}</Badge>}
          </span>
        )}
        <ChartKey swatch="owner" label="Owner used" value={focus && units(focus.ownerUsed)} />
        <ChartKey swatch="sold" label="Sold" value={focus && units(focus.sold)} />
        {focus && !focus.closed ? (
          <ChartKey swatch="open" label="Unclaimed" value={units(Math.max(0, focus.capacity - focus.ownerUsed - focus.sold))} />
        ) : (
          <ChartKey swatch="expired" label="Expired" value={focus && units(focus.expired)} />
        )}
        <ChartKey swatch="baseline" label="No-sale baseline" value={focus && `${units(focus.baselineExpired)} lost`} />
        {focus && <ChartKey swatch="price" label="Revenue" value={usd(focus.revenue)} />}
      </div>

      <div ref={ref} className="relative mt-[12px]" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`Capacity of the last ${shown.length} epochs split into owner use, units sold and units expired`}
            onPointerLeave={() => setActive(null)}
          >
            <defs>
              <pattern id={hatchId} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="4" height="4" fill="rgb(255 91 31 / 0.12)" />
                <line x1="0" y1="0" x2="0" y2="4" className="stroke-app-expired" strokeWidth="1.2" />
              </pattern>
            </defs>
            {[0, max / 2, max].map((tick) => (
              <g key={tick}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke="var(--arche-line)" strokeDasharray={tick === 0 ? undefined : "3 4"} />
                <text x={PAD.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="arche-mono fill-app-faint text-[11px]">
                  {units(tick)}
                </text>
              </g>
            ))}

            {shown.map((e, i) => {
              const x = groupX(i);
              const isActive = focus === e;
              const expired = e.closed ? e.expired : 0;
              const segments = [
                { key: "owner", from: 0, to: e.ownerUsed, className: "fill-app-owner" },
                { key: "sold", from: e.ownerUsed, to: e.ownerUsed + e.sold, className: "fill-app-sold" },
                { key: "expired", from: e.ownerUsed + e.sold, to: e.ownerUsed + e.sold + expired, className: "fill-app-expired" },
              ].filter((s) => s.to > s.from);
              const showLabel = i === shown.length - 1 || (firstSlot + i) % 5 === 4;
              return (
                <g key={e.epoch}>
                  {isActive && (
                    <rect x={PAD.left + (firstSlot + i) * slot} y={PAD.top - 8} width={slot} height={plotHeight + 8} className="fill-arche-accent/6" />
                  )}
                  {segments.map((s, index) => {
                    const top = y(s.to);
                    const bottom = y(s.from) - (index > 0 ? 1.5 : 0);
                    const height = Math.max(1.5, bottom - top);
                    return <rect key={s.key} x={x} y={bottom - height} width={barWidth} height={height} className={s.className} />;
                  })}
                  {!e.closed && e.capacity > e.ownerUsed + e.sold && (
                    <rect
                      x={x + 0.5}
                      y={y(e.capacity) + 0.5}
                      width={barWidth - 1}
                      height={Math.max(0, y(e.ownerUsed + e.sold) - y(e.capacity) - 2)}
                      className="fill-none stroke-black/40"
                      strokeDasharray="3 3"
                    />
                  )}
                  {e.closed && e.baselineExpired > 0 && (
                    <rect
                      x={x + barWidth + 3}
                      y={y(e.baselineExpired)}
                      width={ghostWidth}
                      height={y(0) - y(e.baselineExpired)}
                      fill={`url(#${hatchId})`}
                      className="stroke-app-expired"
                      strokeWidth={1}
                    />
                  )}
                  {showLabel && (
                    <text x={x + barWidth / 2} y={HEIGHT - 6} textAnchor="middle" className={`arche-mono text-[11px] ${isActive ? "fill-black" : "fill-app-faint"}`}>
                      {e.epoch}
                    </text>
                  )}
                  <rect
                    x={PAD.left + (firstSlot + i) * slot}
                    y={0}
                    width={slot}
                    height={HEIGHT}
                    fill="transparent"
                    className={epochHref ? "cursor-pointer" : undefined}
                    onPointerEnter={() => setActive(i)}
                    onClick={epochHref ? () => router.push(epochHref(e.epoch)) : undefined}
                  />
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
