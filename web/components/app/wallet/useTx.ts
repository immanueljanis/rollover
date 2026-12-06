"use client";

import { useState } from "react";
import type { Hex, TransactionReceipt } from "viem";
import { usePublicClient } from "wagmi";
import { SEPOLIA_ID } from "./config";
import { walletErrorMessage } from "./errors";

export type TxState =
  | { readonly status: "idle" }
  | { readonly status: "signing" }
  | { readonly status: "mining"; readonly hash: Hex }
  | { readonly status: "done"; readonly hash: Hex; readonly receipt: TransactionReceipt }
  | { readonly status: "failed"; readonly message: string; readonly hash?: Hex };

export function useTx() {
  const client = usePublicClient({ chainId: SEPOLIA_ID });
  const [state, setState] = useState<TxState>({ status: "idle" });

  async function send(submit: () => Promise<Hex>): Promise<TransactionReceipt | null> {
    setState({ status: "signing" });
    let hash: Hex;
    try {
      hash = await submit();
    } catch (error) {
      setState({ status: "failed", message: walletErrorMessage(error) });
      return null;
    }
    setState({ status: "mining", hash });
    try {
      if (!client) throw new Error("No Sepolia RPC client");
      const receipt = await client.waitForTransactionReceipt({ hash, timeout: 180_000 });
      if (receipt.status === "reverted") {
        setState({ status: "failed", message: "The transaction reverted on-chain.", hash });
        return null;
      }
      setState({ status: "done", hash, receipt });
      return receipt;
    } catch (error) {
      setState({ status: "failed", message: walletErrorMessage(error), hash });
      return null;
    }
  }

  const busy = state.status === "signing" || state.status === "mining";
  return { state, busy, send, reset: () => setState({ status: "idle" }) };
}
