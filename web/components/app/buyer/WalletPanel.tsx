"use client";

import type { Address } from "viem";
import { AddressName } from "@/components/app/ui/AddressName";
import { Badge } from "@/components/app/ui/Badge";
import { Skeleton } from "@/components/app/ui/EmptyState";
import { Panel } from "@/components/app/ui/Panel";
import { Stat } from "@/components/app/ui/Stat";
import { CIRCLE_FAUCET } from "@/components/app/wallet/config";
import { ConnectButton } from "@/components/app/wallet/ConnectButton";
import { useWallet } from "@/components/app/wallet/useWallet";
import { usd } from "@/lib/format";
import { useUsdcBalance } from "./useUsdcBalance";

function FaucetLink() {
  return (
    <a href={CIRCLE_FAUCET} target="_blank" rel="noreferrer" className="arche-mono app-link text-[13px]">
      Get test USDC at faucet.circle.com (pick Ethereum Sepolia) ↗
    </a>
  );
}

export function WalletPanel({ asset, price, className = "" }: { asset: Address | undefined; price: number | undefined; className?: string }) {
  const wallet = useWallet();
  const address = wallet.kind === "ready" ? wallet.address : undefined;
  const balance = useUsdcBalance(asset, address);
  const short = balance.data !== undefined && price !== undefined && balance.data < BigInt(price);

  return (
    <Panel
      eyebrow="Your wallet"
      title={wallet.kind === "ready" ? "Ready to buy" : wallet.kind === "wrong-network" ? "Wrong network" : "Connect to buy"}
      description="You only need Sepolia USDC. You sign a payment; the agent pays the gas when it settles, so no ETH is needed."
      className={className}
    >
      {wallet.kind === "ready" && address ? (
        <div className="flex flex-col gap-[18px]">
          <Stat
            label="Sepolia USDC"
            value={balance.data === undefined ? <Skeleton className="h-[30px] w-[120px]" /> : usd(balance.data)}
            size="lg"
            sub={<AddressName address={address} />}
          />
          {short && <Badge tone="alert">Not enough USDC for one request</Badge>}
          <FaucetLink />
        </div>
      ) : (
        <div className="flex flex-col items-start gap-[16px]">
          <p className="arche-mono text-[13px] leading-[20px] text-app-muted">
            {wallet.kind === "wrong-network"
              ? "Switch your wallet to Ethereum Sepolia (11155111). Wallets refuse to sign typed data for another chain."
              : "MetaMask, Rabby, Brave Wallet or any browser wallet works."}
          </p>
          <ConnectButton />
          <FaucetLink />
        </div>
      )}
    </Panel>
  );
}
