"use client";

import { useId, useState, type PointerEvent } from "react";
import { clockTime } from "@/lib/format";
import { useSize } from "@/lib/hooks";

export type RatePlotPoint = { readonly time: number; readonly rate: number; readonly note: string };

const HEIGHT = 220;
const PAD = { top: 16, right: 12, bottom: 26, left: 72 };

/** Step line of the exchange rate: flat between compounds, one step up at each, extended to `now`. */
export function RateChart({ points, now }: { points: readonly RatePlotPoint[]; now: number }) {
  const [ref, { width }] = useSize<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const fillId = useId();
  if (points.length === 0) return null;
  const rates = points.map((p) => p.rate);
  const low = Math.min(...rates);
  const high = Math.max(...rates);
  const pad = Math.max((high - low) * 0.18, high * 0.0004);
  const yMin = low - pad;
  const yMax = high + pad;
  const t0 = points[0].time;
  const last = points[points.length - 1];
  const t1 = Math.max(now, last.time, t0 + 60);
  const plotWidth = Math.max(0, width - PAD.left - PAD.right);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + ((t - t0) / (t1 - t0)) * plotWidth;
  const y = (r: number) => PAD.top + plotHeight - ((r - yMin) / (yMax - yMin)) * plotHeight;
  const digits = high - low < 0.001 ? 6 : 4;
  const line = points.reduce((d, p, i) => (i === 0 ? `M${x(p.time)},${y(p.rate)}` : `${d}H${x(p.time)}V${y(p.rate)}`), "") + `H${x(t1)}`;
  const area = `${line}V${y(yMin)}H${x(t0)}Z`;
  const focus = points[active ?? points.length - 1];

  function onMove(event: PointerEvent<SVGSVGElement>) {
    const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
    let nearest = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.time) - px) < Math.abs(x(points[nearest].time) - px)) nearest = i;
    });
    setActive(nearest);
  }

  return (
    <div className="min-w-0">
      <p className="arche-mono min-h-[20px] text-[12px] text-app-muted" aria-live="polite">
        {focus.note} <span className="text-app-faint">at {clockTime(focus.time)}</span>
        <span className="app-num ml-[8px] text-black">{focus.rate.toFixed(6)}</span>
      </p>
      <div ref={ref} className="mt-[12px]" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`rCAP exchange rate from ${points[0].rate.toFixed(digits)} to ${last.rate.toFixed(digits)} CAP`}
            onPointerMove={onMove}
            onPointerLeave={() => setActive(null)}
          >
            <defs>
              <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#0700ff" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#0700ff" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[yMin + pad, (yMin + yMax) / 2, yMax - pad].map((tick, i) => (
              <g key={i}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke="var(--arche-line)" strokeDasharray="3 4" />
                <text x={PAD.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="arche-mono fill-app-faint text-[11px]">
                  {tick.toFixed(digits)}
                </text>
              </g>
            ))}
            <path d={area} fill={`url(#${fillId})`} />
            <path d={line} className="fill-none stroke-arche-accent" strokeWidth={2} strokeLinejoin="miter" />
            {points.map((p, i) => (
              <rect
                key={i}
                x={x(p.time) - (i === active ? 4 : 3)}
                y={y(p.rate) - (i === active ? 4 : 3)}
                width={i === active ? 8 : 6}
                height={i === active ? 8 : 6}
                className={i === 0 ? "fill-arche-bg stroke-arche-accent" : "fill-arche-accent stroke-arche-bg"}
                strokeWidth={1.5}
              />
            ))}
            <text x={PAD.left} y={HEIGHT - 6} className="arche-mono fill-app-faint text-[11px]">
              {clockTime(t0)}
            </text>
            <text x={width - PAD.right} y={HEIGHT - 6} textAnchor="end" className="arche-mono fill-app-faint text-[11px]">
              now
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}
