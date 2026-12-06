"use client";

import { vaultAbi } from "@rollover/core";
import { useEffect, useState } from "react";
import { formatUnits } from "viem";
import { sepoliaClient } from "../ens/client";

const VAULT = "0x3a0Ed69808b40025fD50888E4d131F31F1558f5e";
const CAP_DECIMALS = 18;
const RATE_POLL_MS = 30_000;
const RATE_DIGITS = 6;

async function readRate() {
  const decimals = await sepoliaClient.readContract({ address: VAULT, abi: vaultAbi, functionName: "decimals" });
  const assets = await sepoliaClient.readContract({
    address: VAULT,
    abi: vaultAbi,
    functionName: "convertToAssets",
    args: [10n ** BigInt(decimals)],
  });
  return Number(formatUnits(assets, CAP_DECIMALS));
}

export function LiveRate({ fallback, className = "" }: { fallback: string; className?: string }) {
  const [rate, setRate] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const load = () =>
      readRate().then(
        (value) => active && setRate(value),
        () => undefined,
      );
    load();
    const timer = window.setInterval(load, RATE_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  if (rate === null) return <p className={className}>{fallback}</p>;
  const gain = (rate - 1) * 100;
  return (
    <p className={className} aria-live="polite">
      LIVE · 1 rCAP = {rate.toFixed(RATE_DIGITS)} CAP ({gain >= 0 ? "+" : ""}
      {gain.toFixed(2)}%)
    </p>
  );
}
