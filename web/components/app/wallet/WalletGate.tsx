"use client";

import type { ReactNode } from "react";
import type { Address } from "viem";
import { EmptyState } from "@/components/app/ui/EmptyState";
import { ConnectButton } from "./ConnectButton";
import { useWallet } from "./useWallet";

export function WalletGate({ why, children }: { why: ReactNode; children: (address: Address) => ReactNode }) {
  const wallet = useWallet();
  if (wallet.kind === "ready") return children(wallet.address);
  if (wallet.kind === "wrong-network") {
    return (
      <EmptyState title="Switch to Sepolia" action={<ConnectButton />}>
        Your wallet is on chain {wallet.chainId}. Rollover lives on Ethereum Sepolia (11155111); wallets refuse to sign for another chain.
      </EmptyState>
    );
  }
  return (
    <EmptyState title={wallet.kind === "connecting" ? "Connecting…" : "Connect a wallet"} action={<ConnectButton />}>
      {why}
    </EmptyState>
  );
}
