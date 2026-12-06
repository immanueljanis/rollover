export type SwatchKind = "owner" | "sold" | "expired" | "baseline" | "open" | "list" | "floor" | "price";

const SWATCH: Record<SwatchKind, string> = {
  owner: "bg-app-owner",
  sold: "bg-app-sold",
  expired: "bg-app-expired",
  baseline: "app-hatch border border-app-expired",
  open: "border border-dashed border-black/40",
  list: "h-0! border-t border-dashed border-black/60",
  floor: "h-0! border-t border-dashed border-app-expired",
  price: "h-[2px]! bg-arche-accent",
};

export function ChartKey({ swatch, label, value }: { swatch: SwatchKind; label: string; value?: string }) {
  return (
    <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] whitespace-nowrap">
      <span aria-hidden className={`inline-block h-[10px] w-[10px] shrink-0 ${SWATCH[swatch]} ${swatch === "list" || swatch === "floor" || swatch === "price" ? "w-[14px]" : ""}`} />
      <span className="text-app-muted">{label}</span>
      {value !== undefined && <span className="app-num text-black">{value}</span>}
    </span>
  );
}

/** Rounds up to a round step of a power of ten whose half is also round, so the 0 / half / max ticks read cleanly. */
export function niceCeil(value: number): number {
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10].find((step) => step * power >= value) ?? 10) * power;
}
