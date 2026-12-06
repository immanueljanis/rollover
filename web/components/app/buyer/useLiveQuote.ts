"use client";

import { useQuery } from "@tanstack/react-query";
import { priceAt } from "@rollover/core";
import { getJson } from "@/lib/gateway";
import { useNow } from "@/lib/hooks";
import { useQuote } from "@/lib/live";

interface Pricing {
  readonly listPricePerUnit: number;
  readonly epochLength: number;
  readonly asset: `0x${string}`;
}

export function useLiveQuote(gatewayUrl: string | null | undefined) {
  const polled = useQuote();
  const pricing = useQuery({
    queryKey: ["pricing", gatewayUrl],
    queryFn: () => getJson<Pricing>(gatewayUrl ?? "", "/pricing"),
    enabled: Boolean(gatewayUrl),
    staleTime: Infinity,
  });
  const now = useNow();
  const data = polled.data;
  const epochLength = pricing.data?.epochLength;

  const live =
    data && polled.at && epochLength && now
      ? (() => {
          const serverNow = now / 1_000 + (data.now - polled.at / 1_000);
          const rolled = Math.max(0, Math.floor((serverNow - data.epochStart) / epochLength));
          const elapsed = serverNow - data.epochStart - rolled * epochLength;
          return {
            epoch: data.quote.epoch + rolled,
            elapsed,
            left: epochLength - elapsed,
            price: priceAt(data.curve, elapsed, epochLength),
            stale: rolled > 0,
          };
        })()
      : null;

  return { response: data, error: polled.error, epochLength, live, asset: data?.quote.asset ?? pricing.data?.asset };
}
