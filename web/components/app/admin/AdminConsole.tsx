"use client";

import { vaultAbi } from "@rollover/core";
import { isAddressEqual, type Address } from "viem";
import { useReadContract } from "wagmi";
import { AddressName } from "@/components/app/ui/AddressName";
import { EmptyState, Loading } from "@/components/app/ui/EmptyState";
import { WalletGate } from "@/components/app/wallet/WalletGate";
import { useVaultTarget } from "@/components/app/wallet/useVaultTarget";
import { PolicyForm } from "./PolicyForm";
import { RejectionDemo } from "./RejectionDemo";

function AdminView({ address }: { address: Address }) {
  const target = useVaultTarget();
  const vault = target.data?.address;
  const owner = useReadContract({ address: vault, abi: vaultAbi, functionName: "owner", query: { enabled: Boolean(vault), staleTime: 60_000 } });

  if (!vault || owner.data === undefined) {
    return owner.error || target.error ? (
      <EmptyState tone="alert" title="Could not read the vault owner">
        {(owner.error ?? target.error)?.message}
      </EmptyState>
    ) : (
      <Loading label="Checking the vault owner…" />
    );
  }
  if (!isAddressEqual(owner.data, address)) {
    return (
      <EmptyState title="Admin only">
        This page acts as the vault&apos;s owner. Connected: <AddressName address={address} />. Vault owner: <AddressName address={owner.data} />.
      </EmptyState>
    );
  }
  return (
    <div className="grid grid-cols-12 gap-[20px]">
      <RejectionDemo admin={address} gatewayUrl={target.data?.gatewayUrl} className="col-span-5 tablet:col-span-12 phone:col-span-12" />
      <PolicyForm vault={vault} className="col-span-7 tablet:col-span-12 phone:col-span-12" />
    </div>
  );
}

export function AdminConsole() {
  return <WalletGate why="Connect the vault owner's wallet.">{(address) => <AdminView key={address} address={address} />}</WalletGate>;
}
