"use client";

import { vaultAbi } from "@rollover/core";
import { erc20Abi, type Address } from "viem";
import { useBalance, useReadContract, useReadContracts } from "wagmi";

const REFRESH_MS = 6_000;

export function useOwnerPosition(vault: Address | undefined, owner: Address) {
  const asset = useReadContract({ address: vault, abi: vaultAbi, functionName: "asset", query: { enabled: Boolean(vault), staleTime: Infinity } });
  const cap = asset.data;
  const reads = useReadContracts({
    allowFailure: false,
    contracts:
      vault && cap
        ? ([
            { address: vault, abi: vaultAbi, functionName: "decimals" },
            { address: vault, abi: vaultAbi, functionName: "balanceOf", args: [owner] },
            { address: vault, abi: vaultAbi, functionName: "totalSupply" },
            { address: vault, abi: vaultAbi, functionName: "capacity" },
            { address: vault, abi: vaultAbi, functionName: "maxRedeem", args: [owner] },
            { address: cap, abi: erc20Abi, functionName: "decimals" },
            { address: cap, abi: erc20Abi, functionName: "symbol" },
            { address: cap, abi: erc20Abi, functionName: "balanceOf", args: [owner] },
            { address: cap, abi: erc20Abi, functionName: "allowance", args: [owner, vault] },
          ] as const)
        : [],
    query: { enabled: Boolean(vault && cap), refetchInterval: REFRESH_MS },
  });
  const shares = reads.data?.[1];
  const value = useReadContract({
    address: vault,
    abi: vaultAbi,
    functionName: "convertToAssets",
    args: shares !== undefined ? [shares] : undefined,
    query: { enabled: Boolean(vault) && shares !== undefined, refetchInterval: REFRESH_MS },
  });
  const eth = useBalance({ address: owner, query: { refetchInterval: REFRESH_MS * 5 } });

  const data =
    vault && cap && reads.data?.length === 9
      ? (() => {
          const [shareDecimals, balance, totalSupply, capacity, maxRedeem, capDecimals, capSymbol, capBalance, allowance] = reads.data;
          return {
            vault,
            cap,
            shareDecimals,
            balance,
            totalSupply,
            capacity,
            maxRedeem,
            capDecimals,
            capSymbol,
            capBalance,
            allowance,
            assets: value.data,
            allowancePerEpoch: totalSupply > 0n ? (capacity * balance) / totalSupply : 0n,
            eth: eth.data?.value,
          };
        })()
      : undefined;

  const refetch = () => {
    void reads.refetch();
    void value.refetch();
    void eth.refetch();
  };

  return { data, error: asset.error ?? reads.error, refetch };
}

export type OwnerPosition = NonNullable<ReturnType<typeof useOwnerPosition>["data"]>;
