import type { ReactNode } from "react";
import { EXPLORER } from "@/lib/chain";
import { shortAddress } from "@/lib/format";

export function TxLink({ hash, label, className = "" }: { hash: string; label?: ReactNode; className?: string }) {
  return (
    <a href={`${EXPLORER}/tx/${hash}`} target="_blank" rel="noreferrer" className={`arche-mono app-link text-[12px] whitespace-nowrap ${className}`}>
      {label ?? `${hash.slice(0, 8)}…${hash.slice(-4)}`}
      <span aria-hidden> ↗</span>
      <span className="sr-only"> (opens Etherscan)</span>
    </a>
  );
}

export function AddressLink({ address, children, className = "" }: { address: string; children?: ReactNode; className?: string }) {
  return (
    <a href={`${EXPLORER}/address/${address}`} target="_blank" rel="noreferrer" className={`arche-mono app-link whitespace-nowrap ${className}`}>
      {children ?? shortAddress(address)}
      <span className="sr-only"> (opens Etherscan)</span>
    </a>
  );
}
