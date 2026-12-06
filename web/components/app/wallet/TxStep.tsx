import { Badge } from "@/components/app/ui/Badge";
import { TxLink } from "@/components/app/ui/TxLink";
import type { TxState } from "./useTx";

const BADGE = {
  idle: null,
  signing: <Badge tone="live">Confirm in wallet</Badge>,
  mining: <Badge tone="live">Mining</Badge>,
  done: <Badge tone="accent">Confirmed</Badge>,
  failed: <Badge tone="alert">Failed</Badge>,
} as const;

export function TxStep({ index, label, state, skipped }: { index: number; label: string; state: TxState; skipped?: string }) {
  return (
    <li className="flex flex-col gap-[4px] border-t border-dashed border-arche-line py-[10px]">
      <div className="flex items-center justify-between gap-[10px]">
        <span className="arche-mono text-[13px] leading-[20px] text-black">
          <span className="mr-[8px] text-arche-accent">{String(index).padStart(2, "0")}</span>
          {label}
        </span>
        {skipped && state.status === "idle" ? <Badge>Not needed</Badge> : BADGE[state.status]}
      </div>
      {"hash" in state && state.hash && <TxLink hash={state.hash} />}
      {state.status === "failed" && <p className="arche-mono text-[12px] leading-[18px] text-app-alert">{state.message}</p>}
      {skipped && state.status === "idle" && <p className="arche-mono text-[12px] leading-[18px] text-app-faint">{skipped}</p>}
    </li>
  );
}
