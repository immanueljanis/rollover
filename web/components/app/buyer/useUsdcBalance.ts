"use client";

import { erc20Abi, type Address } from "viem";
import { useReadContract } from "wagmi";

export function useUsdcBalance(asset: Address | undefined, owner: Address | undefined) {
  return useReadContract({
    address: asset,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: owner ? [owner] : undefined,
    query: { enabled: Boolean(asset && owner), refetchInterval: 6_000 },
  });
}
