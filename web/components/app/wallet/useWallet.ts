"use client";

import type { Address } from "viem";
import { useConnection } from "wagmi";
import { SEPOLIA_ID } from "./config";

export type WalletStatus =
  | { readonly kind: "disconnected" }
  | { readonly kind: "connecting" }
  | { readonly kind: "wrong-network"; readonly address: Address; readonly chainId: number }
  | { readonly kind: "ready"; readonly address: Address };

export function useWallet(): WalletStatus {
  const connection = useConnection();
  if (connection.status === "connected") {
    return connection.chainId === SEPOLIA_ID
      ? { kind: "ready", address: connection.address }
      : { kind: "wrong-network", address: connection.address, chainId: connection.chainId };
  }
  if (connection.status === "disconnected") return { kind: "disconnected" };
  return { kind: "connecting" };
}
