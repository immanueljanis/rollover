"use client";

import { useQuery } from "@tanstack/react-query";
import { resolveVault } from "@/lib/chain";
import { VAULT_INPUT } from "./config";

export function useVaultTarget() {
  return useQuery({
    queryKey: ["vault-target", VAULT_INPUT],
    queryFn: () => resolveVault(VAULT_INPUT),
    enabled: VAULT_INPUT !== "",
    staleTime: Infinity,
    retry: 3,
  });
}
