import type { Metadata } from "next";
import { BuyerConsole } from "@/components/app/buyer/BuyerConsole";
import { PageHead } from "@/components/app/wallet/PageHead";

export const metadata: Metadata = {
  title: "Try as a buyer · Rollover",
  description: "Buy one request of unused AI capacity with a gasless USDC signature (HTTP 402 + EIP-3009) and watch it settle into the vault.",
};

export default function TryPage() {
  return (
    <>
      <PageHead eyebrow="Try as a buyer" title="Buy one request of capacity that would expire.">
        Quote, sign, pay, answer, settle. The gateway prices with HTTP 402, you sign an EIP-3009 USDC authorization, and the agent settles it into
        the vault on-chain. You need Sepolia USDC only, no ETH.
      </PageHead>
      <BuyerConsole />
    </>
  );
}
