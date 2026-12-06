import { Panel } from "@/components/app/ui/Panel";
import { Stat } from "@/components/app/ui/Stat";
import { Skeleton } from "@/components/app/ui/EmptyState";
import { token, units } from "@/lib/format";
import type { OwnerPosition } from "./useOwnerPosition";

const PCT_DIGITS = 2;

export function PositionPanel({ position, className = "" }: { position: OwnerPosition | undefined; className?: string }) {
  const p = position;
  const share = p && p.totalSupply > 0n ? Number((p.balance * 1_000_000n) / p.totalSupply) / 10_000 : 0;
  return (
    <Panel
      eyebrow="Your position"
      title="rCAP is your claim on the vault"
      description="Deposit CAP, receive rCAP. Each epoch you keep a guaranteed slice of capacity; what you do not use is sold and compounds back into CAP, so 1 rCAP is worth more CAP over time."
      className={className}
    >
      <div className="grid grid-cols-4 gap-[20px] tablet:grid-cols-2 phone:grid-cols-1">
        <Stat
          size="lg"
          label="rCAP balance"
          value={p ? token(p.balance, p.shareDecimals, 4) : <Skeleton className="h-[36px] w-[120px]" />}
          sub={p ? `${p.shareDecimals} decimals` : undefined}
        />
        <Stat
          size="lg"
          tone="accent"
          label={`Worth in ${p?.capSymbol ?? "CAP"}`}
          value={p && p.assets !== undefined ? token(p.assets, p.capDecimals, 4) : <Skeleton className="h-[36px] w-[120px]" />}
          sub="convertToAssets(balance)"
        />
        <Stat
          size="lg"
          label="Your allowance"
          value={p ? units(p.allowancePerEpoch) : <Skeleton className="h-[36px] w-[80px]" />}
          unit="units / epoch"
          sub={p ? `floor(${units(p.capacity)} × your share)` : undefined}
        />
        <Stat
          size="lg"
          label="Share of vault"
          value={p ? `${share.toFixed(PCT_DIGITS)}%` : <Skeleton className="h-[36px] w-[80px]" />}
          sub={p ? `${token(p.capBalance, p.capDecimals, 2)} ${p.capSymbol} in your wallet` : undefined}
        />
      </div>
    </Panel>
  );
}
