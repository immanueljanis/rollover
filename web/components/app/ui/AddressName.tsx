"use client";

import type { Address } from "viem";
import { shortAddress } from "@/lib/format";
import { useEnsNames } from "@/lib/hooks";
import { AddressLink } from "./TxLink";

export type AddressNameProps = {
  address: Address;
  name?: string | null;
  link?: boolean;
  className?: string;
};

export function AddressName({ address, name, link = true, className = "" }: AddressNameProps) {
  const looked = useEnsNames(name === undefined ? [address] : []);
  const resolved = name === undefined ? looked[address] : name;
  const label = resolved ? (
    <span title={address}>{resolved}</span>
  ) : (
    <span title={address}>{shortAddress(address)}</span>
  );
  if (!link) return <span className={`arche-mono whitespace-nowrap ${className}`}>{label}</span>;
  return (
    <AddressLink address={address} className={className}>
      {label}
    </AddressLink>
  );
}
