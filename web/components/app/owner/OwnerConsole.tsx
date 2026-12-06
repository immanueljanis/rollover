"use client";

import type { Address } from "viem";
import { EmptyState, Loading } from "@/components/app/ui/EmptyState";
import { WalletGate } from "@/components/app/wallet/WalletGate";
import { useVaultTarget } from "@/components/app/wallet/useVaultTarget";
import { DepositPanel } from "./DepositPanel";
import { OwnerChat } from "./OwnerChat";
import { PositionPanel } from "./PositionPanel";
import { RedeemPanel } from "./RedeemPanel";
import { useOwnerPosition } from "./useOwnerPosition";

const SEPOLIA_ETH_FAUCET = "https://cloud.google.com/application/web3/faucet/ethereum/sepolia";

function OwnerView({ owner }: { owner: Address }) {
  const target = useVaultTarget();
  const { data: position, error, refetch } = useOwnerPosition(target.data?.address, owner);
  const outsider = position && position.balance === 0n && position.capBalance === 0n;

  return (
    <div className="grid grid-cols-12 gap-[20px]">
      <PositionPanel position={position} className="col-span-12" />
      {error && !position ? (
        <EmptyState tone="alert" title="Could not read the vault" className="col-span-12">
          {error.message}
        </EmptyState>
      ) : outsider ? (
        <EmptyState title="You have no CAP yet" className="col-span-12">
          CAP stands for provider capacity and only the vault admin can mint it on this testnet, so most visitors hold none. That is expected: the
          owner side is shown here for completeness. To try Rollover yourself, buy a request on the Try as a buyer page with Sepolia USDC.
        </EmptyState>
      ) : null}
      {position ? (
        <>
          {position.eth === 0n && (
            <EmptyState title="Deposit and redeem need gas" className="col-span-12">
              They are ordinary transactions. Get a little Sepolia ETH from a{" "}
              <a href={SEPOLIA_ETH_FAUCET} target="_blank" rel="noreferrer" className="app-link">
                Sepolia faucet ↗
              </a>
              . Chatting as owner needs no gas.
            </EmptyState>
          )}
          <DepositPanel owner={owner} position={position} onDone={refetch} className="col-span-6 tablet:col-span-12 phone:col-span-12" />
          <RedeemPanel owner={owner} position={position} onDone={refetch} className="col-span-6 tablet:col-span-12 phone:col-span-12" />
          <OwnerChat gatewayUrl={target.data?.gatewayUrl} owner={owner} hasShares={position.balance > 0n} className="col-span-12" />
        </>
      ) : (
        !error && <Loading label="Reading your position from the vault…" className="col-span-12" />
      )}
    </div>
  );
}

export function OwnerConsole() {
  return (
    <WalletGate why="Connect the wallet that holds rCAP to see your share, deposit or redeem, and chat for free within your allowance.">
      {(address) => <OwnerView key={address} owner={address} />}
    </WalletGate>
  );
}
