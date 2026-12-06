"use client";

import { useState, type PointerEvent } from "react";
import { priceAt, type PriceCurve } from "@rollover/core";
import type { EpochRecord } from "@/lib/gateway";
import { useSize } from "@/lib/hooks";
import { clockTime, units, usd } from "@/lib/format";

/** Bars shown at once; the newest epoch sits at the right edge and older ones scroll off the left. */
export const EPOCH_SLOTS = 20;

/** Rounds up to a round step of a power of ten whose half is also round, so the 0 / half / max ticks read cleanly. */
function niceCeil(value: number): number {
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10].find((step) => step * power >= value) ?? 10) * power;
}

/** A bar segment as a path; `radius` rounds only the top corners so data ends stay anchored to the baseline. */
function barPath(x: number, top: number, width: number, height: number, radius: number): string {
  const r = Math.min(radius, height, width / 2);
  return `M${x},${top + height}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${top + height}Z`;
}

function Swatch({ className, hatched }: { className: string; hatched?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-block size-2.5 shrink-0 rounded-[3px] ${className} ${hatched ? "hatch" : ""}`}
    />
  );
}

/** One labeled value with its series swatch; text keeps the text colors and the swatch carries identity. */
export function Key({ swatch, hatched, label, value }: { swatch: string; hatched?: boolean; label: string; value?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Swatch className={swatch} hatched={hatched} />
      <span className="text-muted">{label}</span>
      {value !== undefined && <span className="font-mono tabular-nums text-ink">{value}</span>}
    </span>
  );
}

const CAP_HEIGHT = 236;
const CAP_PAD = { top: 18, right: 4, bottom: 26, left: 44 };

/**
 * Stacked owner / sold / expired bars per epoch, each next to a hatched bar of what would have expired with no
 * sales (capacity minus owner use). An open epoch shows its unclaimed rest as a dashed outline; one after
 * `currentEpoch` is the next window, which the agent opens one epoch ahead.
 */
export function CapacityChart({ epochs, currentEpoch }: { epochs: readonly EpochRecord[]; currentEpoch?: number }) {
  const [ref, { width }] = useSize<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const shown = epochs.slice(-EPOCH_SLOTS);
  const focus = (active !== null ? shown[active] : undefined) ?? shown.findLast((e) => e.closed) ?? shown.at(-1);

  const plotWidth = Math.max(0, width - CAP_PAD.left - CAP_PAD.right);
  const plotHeight = CAP_HEIGHT - CAP_PAD.top - CAP_PAD.bottom;
  const slot = plotWidth / EPOCH_SLOTS;
  const firstSlot = EPOCH_SLOTS - shown.length;
  const max = niceCeil(Math.max(1, ...shown.map((e) => e.capacity)));
  const y = (value: number) => CAP_PAD.top + plotHeight - (value / max) * plotHeight;
  const barWidth = Math.min(30, slot * 0.5);
  const ghostWidth = Math.max(3, Math.min(9, slot * 0.17));
  const groupWidth = barWidth + 3 + ghostWidth;
  const groupX = (i: number) => CAP_PAD.left + (firstSlot + i) * slot + (slot - groupWidth) / 2;
  const ticks = [0, max / 2, max];

  return (
    <div>
      <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]" aria-live="polite">
        {focus && (
          <span className="font-medium text-ink">
            Epoch <span className="font-mono tabular-nums">{units(focus.epoch)}</span>
            {!focus.closed && (
              <span className="ml-2 rounded bg-brass/15 px-1.5 py-0.5 text-[11px] font-semibold text-brass">
                {currentEpoch !== undefined && focus.epoch > currentEpoch ? "NEXT" : "LIVE"}
              </span>
            )}
          </span>
        )}
        <Key swatch="bg-owner" label="Owner used" value={focus && units(focus.ownerUsed)} />
        <Key swatch="bg-sold" label="Sold" value={focus && units(focus.sold)} />
        {focus?.closed === false ? (
          <Key swatch="border border-dashed border-faint" label="Unclaimed" value={units(focus.capacity - focus.ownerUsed - focus.sold)} />
        ) : (
          <Key swatch="bg-expired" label="Expired" value={focus && units(focus.expired)} />
        )}
        <Key swatch="border border-expired" hatched label="No-sale baseline" value={focus && `${units(focus.baselineExpired)} expired`} />
        {focus && <span className="text-muted">Revenue <span className="font-mono tabular-nums text-ink">{usd(focus.revenue)}</span></span>}
      </div>

      <div ref={ref} className="relative mt-3" style={{ height: CAP_HEIGHT }}>
        {width > 0 && (
          <svg
            width={width}
            height={CAP_HEIGHT}
            role="img"
            aria-label={`Capacity of the last ${shown.length} epochs split into owner use, units sold and units expired`}
            onPointerLeave={() => setActive(null)}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={CAP_PAD.left} x2={width - CAP_PAD.right} y1={y(tick)} y2={y(tick)} className="stroke-line" />
                <text x={CAP_PAD.left - 10} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-faint font-mono text-[11px]">
                  {units(tick)}
                </text>
              </g>
            ))}

            {shown.map((e, i) => {
              const x = groupX(i);
              const isActive = focus === e;
              const expired = e.closed ? e.expired : 0;
              const segments = [
                { key: "owner", from: 0, to: e.ownerUsed, className: "fill-owner" },
                { key: "sold", from: e.ownerUsed, to: e.ownerUsed + e.sold, className: "fill-sold" },
                { key: "expired", from: e.ownerUsed + e.sold, to: e.ownerUsed + e.sold + expired, className: "fill-expired" },
              ].filter((s) => s.to > s.from);
              const showLabel = i === shown.length - 1 || (firstSlot + i) % 5 === 4;
              return (
                <g key={e.epoch}>
                  {isActive && (
                    <rect x={CAP_PAD.left + (firstSlot + i) * slot} y={CAP_PAD.top - 8} width={slot} height={plotHeight + 8} rx={6} className="fill-raised" />
                  )}
                  {segments.map((s, index) => {
                    const top = y(s.to);
                    const bottom = y(s.from) - (index > 0 ? 2 : 0);
                    const height = Math.max(1.5, bottom - top);
                    return <path key={s.key} d={barPath(x, bottom - height, barWidth, height, index === segments.length - 1 ? 4 : 0)} className={s.className} />;
                  })}
                  {!e.closed && e.capacity > e.ownerUsed + e.sold && (
                    <rect
                      x={x + 0.5}
                      y={y(e.capacity) + 0.5}
                      width={barWidth - 1}
                      height={Math.max(0, y(e.ownerUsed + e.sold) - y(e.capacity) - 3)}
                      rx={3}
                      className="fill-none stroke-faint"
                      strokeDasharray="3 3"
                    />
                  )}
                  {e.closed && e.baselineExpired > 0 && (
                    <path
                      d={barPath(x + barWidth + 3, y(e.baselineExpired), ghostWidth, y(0) - y(e.baselineExpired), 2)}
                      fill="url(#hatch)"
                      className="stroke-expired"
                      strokeWidth={1}
                    />
                  )}
                  {showLabel && (
                    <text x={x + barWidth / 2} y={CAP_HEIGHT - 6} textAnchor="middle" className={`font-mono text-[11px] ${isActive ? "fill-ink" : "fill-faint"}`}>
                      {e.epoch}
                    </text>
                  )}
                  <rect
                    x={CAP_PAD.left + (firstSlot + i) * slot}
                    y={0}
                    width={slot}
                    height={CAP_HEIGHT}
                    fill="transparent"
                    onPointerEnter={() => setActive(i)}
                  />
                </g>
              );
            })}

            <defs>
              <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="4" height="4" className="fill-expired/15" />
                <line x1="0" y1="0" x2="0" y2="4" className="stroke-expired" strokeWidth="1.5" />
              </pattern>
            </defs>
          </svg>
        )}
      </div>
    </div>
  );
}

/** A point on the rate chart: unix time and CAP per rCAP. */
export interface RatePlotPoint {
  readonly time: number;
  readonly rate: number;
  readonly note: string;
}

const RATE_HEIGHT = 208;
const RATE_PAD = { top: 16, right: 12, bottom: 26, left: 76 };

/** Step line of the exchange rate: flat between compounds, one step up at each. Extends to `now`. */
export function RateChart({ points, now }: { points: readonly RatePlotPoint[]; now: number }) {
  const [ref, { width }] = useSize<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const rates = points.map((p) => p.rate);
  const low = Math.min(...rates);
  const high = Math.max(...rates);
  const pad = Math.max((high - low) * 0.18, high * 0.0004);
  const yMin = low - pad;
  const yMax = high + pad;
  const t0 = points[0].time;
  const t1 = Math.max(now, points.at(-1)!.time, t0 + 60);
  const plotWidth = Math.max(0, width - RATE_PAD.left - RATE_PAD.right);
  const plotHeight = RATE_HEIGHT - RATE_PAD.top - RATE_PAD.bottom;
  const x = (t: number) => RATE_PAD.left + ((t - t0) / (t1 - t0)) * plotWidth;
  const y = (r: number) => RATE_PAD.top + plotHeight - ((r - yMin) / (yMax - yMin)) * plotHeight;
  const digits = high - low < 0.001 ? 6 : 4;

  const line = points.reduce((d, p, i) => (i === 0 ? `M${x(p.time)},${y(p.rate)}` : `${d}H${x(p.time)}V${y(p.rate)}`), "") + `H${x(t1)}`;
  const area = `${line}V${y(yMin)}H${x(t0)}Z`;
  const focus = points[active ?? points.length - 1];

  function onMove(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    let nearest = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.time) - px) < Math.abs(x(points[nearest].time) - px)) nearest = i;
    });
    setActive(nearest);
  }

  return (
    <div>
      <p className="min-h-5 text-[13px] text-muted" aria-live="polite">
        {focus.note} <span className="text-faint">at {clockTime(focus.time)}</span>
        <span className="ml-2 font-mono tabular-nums text-ink">{focus.rate.toFixed(6)}</span>
      </p>
      <div ref={ref} className="mt-3" style={{ height: RATE_HEIGHT }}>
        {width > 0 && (
          <svg
            width={width}
            height={RATE_HEIGHT}
            role="img"
            aria-label={`rCAP exchange rate from ${points[0].rate.toFixed(digits)} to ${points.at(-1)!.rate.toFixed(digits)} CAP`}
            onPointerMove={onMove}
            onPointerLeave={() => setActive(null)}
          >
            {[yMin + pad, (yMin + yMax) / 2, yMax - pad].map((tick, i) => (
              <g key={i}>
                <line x1={RATE_PAD.left} x2={width - RATE_PAD.right} y1={y(tick)} y2={y(tick)} className="stroke-line" />
                <text x={RATE_PAD.left - 10} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-faint font-mono text-[11px]">
                  {tick.toFixed(digits)}
                </text>
              </g>
            ))}
            <path d={area} className="fill-sold/10" />
            <path d={line} className="fill-none stroke-sold" strokeWidth={2} strokeLinejoin="round" />
            {points.map((p, i) => (
              <circle
                key={i}
                cx={x(p.time)}
                cy={y(p.rate)}
                r={i === active ? 5.5 : 4}
                className={i === 0 ? "fill-panel stroke-sold" : "fill-sold stroke-panel"}
                strokeWidth={2}
              />
            ))}
            <text x={RATE_PAD.left} y={RATE_HEIGHT - 6} className="fill-faint font-mono text-[11px]">
              {clockTime(t0)}
            </text>
            <text x={width - RATE_PAD.right} y={RATE_HEIGHT - 6} textAnchor="end" className="fill-faint font-mono text-[11px]">
              now
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}

/** The price chart fills its panel's spare height, never less than this. */
const PRICE_MIN_HEIGHT = 220;
const PRICE_PAD = { top: 22, right: 12, bottom: 26, left: 12 };
const CURVE_SAMPLES = 160;

/**
 * The epoch's quote curve from core `priceAt`, with the list price and floor as reference lines. The marker sits at
 * the gateway's quote time and shows the gateway's quoted price.
 */
export function PriceChart({
  curve,
  epochLength,
  elapsed,
  price,
  epoch,
}: {
  curve: PriceCurve;
  epochLength: number;
  elapsed: number;
  price: number;
  epoch: number;
}) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const plotWidth = Math.max(0, width - PRICE_PAD.left - PRICE_PAD.right);
  const plotHeight = Math.max(0, height - PRICE_PAD.top - PRICE_PAD.bottom);
  const yMax = curve.listPrice * 1.14;
  const x = (t: number) => PRICE_PAD.left + (t / epochLength) * plotWidth;
  const y = (p: number) => PRICE_PAD.top + plotHeight - (p / yMax) * plotHeight;
  const at = Math.min(Math.max(elapsed, 0), epochLength);
  const samples = Array.from({ length: CURVE_SAMPLES + 1 }, (_, i) => (i / CURVE_SAMPLES) * epochLength);
  const path = (from: number, to: number) =>
    [from, ...samples.filter((t) => t > from && t < to), to]
      .map((t, i) => `${i === 0 ? "M" : "L"}${x(t).toFixed(1)},${y(priceAt(curve, t, epochLength)).toFixed(1)}`)
      .join("");
  const past = path(0, at);
  const right = width - PRICE_PAD.right;
  const floorLabelBelow = y(0) - y(curve.floor) > 24;

  return (
    <div ref={ref} className="relative flex-1" style={{ minHeight: PRICE_MIN_HEIGHT }}>
      {width > 0 && height > 0 && (
        <svg width={width} height={height} className="absolute inset-0" role="img" aria-label={`Quote curve for epoch ${epoch}; current quote ${usd(price)} per unit`}>
          <line x1={PRICE_PAD.left} x2={right} y1={y(curve.listPrice)} y2={y(curve.listPrice)} className="stroke-muted" strokeDasharray="4 4" />
          <text x={right} y={y(curve.listPrice) - 6} textAnchor="end" className="fill-muted font-mono text-[11px]">
            list {usd(curve.listPrice)}
          </text>
          <line x1={PRICE_PAD.left} x2={right} y1={y(curve.floor)} y2={y(curve.floor)} className="stroke-expired" strokeDasharray="4 4" />
          <text x={right} y={y(curve.floor) + (floorLabelBelow ? 16 : -6)} textAnchor="end" className="fill-muted font-mono text-[11px]">
            floor {usd(curve.floor)}
          </text>
          <line x1={PRICE_PAD.left} x2={right} y1={y(0)} y2={y(0)} className="stroke-line" />

          <path d={`${past}V${y(0)}H${x(0)}Z`} className="fill-brass/10" />
          <path d={path(at, epochLength)} className="fill-none stroke-faint" strokeWidth={1.5} strokeDasharray="2 4" />
          <path d={past} className="fill-none stroke-brass" strokeWidth={2} strokeLinejoin="round" />

          <g key={epoch} className="price-marker" style={{ transform: `translate(${x(at)}px, ${y(price)}px)` }}>
            <line x1={0} x2={0} y1={0} y2={y(0) - y(price)} className="stroke-brass/50" strokeDasharray="2 3" />
            <circle r={5.5} className="fill-brass stroke-panel" strokeWidth={2.5} />
          </g>

          <text x={PRICE_PAD.left} y={height - 6} className="fill-faint font-mono text-[11px]">
            0s
          </text>
          <text x={x(epochLength / 2)} y={height - 6} textAnchor="middle" className="fill-faint font-mono text-[11px]">
            {epochLength / 2}s
          </text>
          <text x={right} y={height - 6} textAnchor="end" className="fill-faint font-mono text-[11px]">
            reset {epochLength}s
          </text>
        </svg>
      )}
    </div>
  );
}
