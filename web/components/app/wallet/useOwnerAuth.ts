"use client";

import { OWNER_AUTH_HEADER, OWNER_AUTH_MAX_AGE, ownerAuthMessage } from "@rollover/core";
import type { Address } from "viem";
import { useSignMessage } from "wagmi";

const SAFETY_MARGIN_S = 30;

export interface OwnerAuth {
  readonly headers: Record<string, string>;
  readonly expiresAt: number;
}

const cache = new Map<Address, { readonly ts: number; readonly header: string }>();

export function useOwnerAuth(address: Address | undefined) {
  const sign = useSignMessage();

  async function authorize(): Promise<OwnerAuth> {
    if (!address) throw new Error("Connect a wallet first.");
    const now = Math.floor(Date.now() / 1000);
    let entry = cache.get(address);
    if (!entry || now - entry.ts >= OWNER_AUTH_MAX_AGE - SAFETY_MARGIN_S) {
      const signature = await sign.mutateAsync({ account: address, message: ownerAuthMessage(now) });
      entry = { ts: now, header: `${address}:${now}:${signature}` };
      cache.set(address, entry);
    }
    return { headers: { [OWNER_AUTH_HEADER]: entry.header }, expiresAt: entry.ts + OWNER_AUTH_MAX_AGE };
  }

  function invalidate() {
    if (address) cache.delete(address);
  }

  return { authorize, invalidate, signing: sign.isPending };
}
