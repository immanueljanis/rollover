"use client";

import { EmptyState } from "@/components/app/ui/EmptyState";
import { VAULT_INPUT } from "@/components/app/wallet/config";
import { useVaultTarget } from "@/components/app/wallet/useVaultTarget";
import { BuyerFlow } from "./BuyerFlow";
import { QuotePanel } from "./QuotePanel";
import { useLiveQuote } from "./useLiveQuote";
import { WalletPanel } from "./WalletPanel";

export function BuyerConsole() {
  const target = useVaultTarget();
  const gatewayUrl = target.data?.gatewayUrl;
  const quote = useLiveQuote(gatewayUrl);
  const price = quote.live?.price ?? quote.response?.quote.pricePerUnit;

  if (!VAULT_INPUT) {
    return <EmptyState tone="alert" title="No vault configured">Set NEXT_PUBLIC_VAULT to the vault&apos;s ENS name or address.</EmptyState>;
  }
  if (target.isError || (target.isSuccess && !gatewayUrl)) {
    return (
      <EmptyState tone="alert" title="Gateway not found">
        {target.error ? `Could not resolve ${VAULT_INPUT}: ${target.error.message}` : `${VAULT_INPUT} has no url text record and NEXT_PUBLIC_GATEWAY_URL is empty.`}
      </EmptyState>
    );
  }

  return (
    <div className="grid grid-cols-12 gap-[20px]">
      <QuotePanel quote={quote} className="col-span-7 tablet:col-span-12 phone:col-span-12" />
      <WalletPanel asset={quote.asset} price={price} className="col-span-5 tablet:col-span-12 phone:col-span-12" />
      <BuyerFlow gatewayUrl={gatewayUrl} asset={quote.asset} price={price} nextEpochIn={quote.live?.left ?? null} className="col-span-12" />
    </div>
  );
}
