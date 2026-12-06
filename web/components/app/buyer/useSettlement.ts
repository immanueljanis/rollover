"use client";

import { useQuery } from "@tanstack/react-query";
import { vaultAbi, type Quote } from "@rollover/core";
import type { Address, Hex } from "viem";
import { usePublicClient } from "wagmi";
import { SEPOLIA_ID } from "@/components/app/wallet/config";
import { getJson } from "@/lib/gateway";
import type { AgentLog } from "@/lib/live";

const LOOKBACK_BLOCKS = 50n;

export type Settlement =
  | { readonly status: "waiting" }
  | { readonly status: "settled"; readonly hash: Hex; readonly blockNumber: bigint }
  | { readonly status: "dropped"; readonly reason: string };

export interface SettlementTarget {
  readonly gatewayUrl: string;
  readonly buyer: Address;
  readonly quote: Quote;
  readonly nonce: Hex;
  readonly fromBlock: bigint | null;
}

export function useSettlement(target: SettlementTarget | null): Settlement | null {
  const client = usePublicClient({ chainId: SEPOLIA_ID });
  const query = useQuery({
    queryKey: ["settlement", target?.nonce],
    enabled: Boolean(target && client),
    refetchInterval: (q) => (q.state.data?.status === "waiting" || !q.state.data ? 4_000 : false),
    retry: false,
    queryFn: async (): Promise<Settlement> => {
      if (!target || !client) return { status: "waiting" };
      const fromBlock = target.fromBlock ?? (await client.getBlockNumber()) - LOOKBACK_BLOCKS;
      const [logs, agent] = await Promise.all([
        client.getContractEvents({
          address: target.quote.payTo,
          abi: vaultAbi,
          eventName: "SaleSettled",
          args: { epoch: BigInt(target.quote.epoch), buyer: target.buyer },
          fromBlock,
          strict: true,
        }),
        getJson<AgentLog>(target.gatewayUrl, "/agent/log").catch(() => null),
      ]);
      const price = BigInt(target.quote.pricePerUnit);
      const match = logs.find((log) => log.args.amount === price) ?? logs[0];
      if (match) return { status: "settled", hash: match.transactionHash, blockNumber: match.blockNumber };
      const dropped = agent?.dropped.find((entry) => entry.nonce.toLowerCase() === target.nonce.toLowerCase());
      if (dropped) return { status: "dropped", reason: dropped.reason };
      return { status: "waiting" };
    },
  });
  return target ? (query.data ?? { status: "waiting" }) : null;
}
