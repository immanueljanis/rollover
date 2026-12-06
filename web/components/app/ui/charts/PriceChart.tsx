"use client";

import { priceAt, type PriceCurve } from "@rollover/core";
import { usd } from "@/lib/format";
import { useSize } from "@/lib/hooks";

const MIN_HEIGHT = 220;
const PAD = { top: 22, right: 12, bottom: 26, left: 12 };
const SAMPLES = 160;

export type PriceChartProps = {
  curve: PriceCurve;
  epochLength: number;
  elapsed: number;
  price: number;
  epoch: number;
};

/** The epoch's quote curve from core `priceAt` with list and floor lines; the marker is the gateway's own quote. */
export function PriceChart({ curve, epochLength, elapsed, price, epoch }: PriceChartProps) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const plotWidth = Math.max(0, width - PAD.left - PAD.right);
  const plotHeight = Math.max(0, height - PAD.top - PAD.bottom);
  const yMax = curve.listPrice * 1.14;
  const x = (t: number) => PAD.left + (t / epochLength) * plotWidth;
  const y = (p: number) => PAD.top + plotHeight - (p / yMax) * plotHeight;
  const at = Math.min(Math.max(elapsed, 0), epochLength);
  const samples = Array.from({ length: SAMPLES + 1 }, (_, i) => (i / SAMPLES) * epochLength);
  const path = (from: number, to: number) =>
    [from, ...samples.filter((t) => t > from && t < to), to]
      .map((t, i) => `${i === 0 ? "M" : "L"}${x(t).toFixed(1)},${y(priceAt(curve, t, epochLength)).toFixed(1)}`)
      .join("");
  const past = path(0, at);
  const right = width - PAD.right;
  const floorLabelBelow = y(0) - y(curve.floor) > 24;

  return (
    <div ref={ref} className="relative min-w-0 flex-1" style={{ minHeight: MIN_HEIGHT }}>
      {width > 0 && height > 0 && (
        <svg width={width} height={height} className="absolute inset-0" role="img" aria-label={`Quote curve for epoch ${epoch}; current quote ${usd(price)} per unit`}>
          <line x1={PAD.left} x2={right} y1={y(curve.listPrice)} y2={y(curve.listPrice)} className="stroke-black/60" strokeDasharray="4 4" />
          <text x={right} y={y(curve.listPrice) - 6} textAnchor="end" className="arche-mono fill-app-muted text-[11px]">
            list {usd(curve.listPrice)}
          </text>
          <line x1={PAD.left} x2={right} y1={y(curve.floor)} y2={y(curve.floor)} className="stroke-app-expired" strokeDasharray="4 4" />
          <text x={right} y={y(curve.floor) + (floorLabelBelow ? 16 : -6)} textAnchor="end" className="arche-mono fill-app-expired-ink text-[11px]">
            owners&apos; floor {usd(curve.floor)}
          </text>
          <line x1={PAD.left} x2={right} y1={y(0)} y2={y(0)} stroke="var(--arche-line)" />
          <path d={`${past}V${y(0)}H${x(0)}Z`} className="fill-arche-accent/8" />
          <path d={path(at, epochLength)} className="fill-none stroke-black/35" strokeWidth={1.5} strokeDasharray="2 4" />
          <path d={past} className="fill-none stroke-arche-accent" strokeWidth={2} strokeLinejoin="round" />
          <g key={epoch} className="app-marker" style={{ transform: `translate(${x(at)}px, ${y(price)}px)` }}>
            <line x1={0} x2={0} y1={0} y2={y(0) - y(price)} className="stroke-arche-accent/50" strokeDasharray="2 3" />
            <rect x={-5} y={-5} width={10} height={10} className="fill-arche-accent stroke-arche-bg" strokeWidth={2} />
          </g>
          <text x={PAD.left} y={height - 6} className="arche-mono fill-app-faint text-[11px]">
            0s
          </text>
          <text x={x(epochLength / 2)} y={height - 6} textAnchor="middle" className="arche-mono fill-app-faint text-[11px]">
            {epochLength / 2}s
          </text>
          <text x={right} y={height - 6} textAnchor="end" className="arche-mono fill-app-faint text-[11px]">
            reset {epochLength}s
          </text>
        </svg>
      )}
    </div>
  );
}
