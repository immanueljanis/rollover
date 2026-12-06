"use client";

import { useChain } from "@/lib/live";
import { AddressLink } from "../ui/TxLink";

export function AppFooter() {
  const snap = useChain().data;
  return (
    <footer className="arche-rails mx-auto w-full max-w-[1440px] px-[30px] phone:px-[15px]">
      <div className="arche-mono flex flex-wrap items-center gap-x-[24px] gap-y-[8px] border-t border-dashed border-arche-line py-[20px] text-[12px] text-app-muted">
        <span>Ethereum Sepolia</span>
        {snap && (
          <>
            <AddressLink address={snap.target.address}>{snap.target.ensName ?? "Vault"} (rCAP)</AddressLink>
            <AddressLink address={snap.info.asset}>{snap.info.assetSymbol}</AddressLink>
            <AddressLink address={snap.info.usdc}>USDC</AddressLink>
            {snap.target.gatewayUrl && <span className="truncate">Gateway {snap.target.gatewayUrl.replace(/^https?:\/\//, "")}</span>}
          </>
        )}
      </div>
    </footer>
  );
}
