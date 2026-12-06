import { createPublicClient, http, isAddress, type Address, type PublicClient } from "viem";
import { mnemonicToAccount, type HDAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { normalize } from "viem/ens";

/** Where the simulation finds its vault and gateway, and which accounts it acts as (design D13). */
export interface SimContext {
  readonly client: PublicClient;
  readonly rpcUrl: string;
  readonly vault: Address;
  readonly vaultName?: string;
  /** `VAULT` is an address, so `vaultName` (if any) came from the vault's primary name. */
  readonly byAddress: boolean;
  readonly gatewayUrl: string;
  readonly mnemonic: string;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required (see sim/.env.example)`);
  return value;
}

/**
 * Resolves `VAULT` (an ENS name or an address) to the vault address and reads the gateway URL from the name's
 * `url` text record. `GATEWAY_URL` is only a development fallback for when no ENS record exists yet.
 */
export async function loadContext(): Promise<SimContext> {
  const rpcUrl = required("RPC_URL");
  const vaultRef = required("VAULT");
  const mnemonic = required("SIM_MNEMONIC");
  const client = createPublicClient({ chain: sepolia, transport: http(rpcUrl) }) as PublicClient;
  const vaultName = isAddress(vaultRef)
    ? ((await client.getEnsName({ address: vaultRef }).catch(() => null)) ?? undefined)
    : normalize(vaultRef);
  const vault = isAddress(vaultRef) ? vaultRef : await client.getEnsAddress({ name: vaultName! });
  if (!vault) throw new Error(`VAULT ${vaultRef} does not resolve to an address`);
  const fromEns = vaultName ? await client.getEnsText({ name: vaultName, key: "url" }).catch(() => null) : null;
  const gatewayUrl = (fromEns || process.env.GATEWAY_URL?.trim() || "").replace(/\/$/, "");
  if (!gatewayUrl) throw new Error("no gateway URL: set the vault name's `url` text record, or GATEWAY_URL for development");
  return { client, rpcUrl, vault, vaultName, byAddress: isAddress(vaultRef), gatewayUrl, mnemonic };
}

/** Owner `i` is `m/44'/60'/0'/0/i`. */
export function ownerAccount(mnemonic: string, i: number): HDAccount {
  return mnemonicToAccount(mnemonic, { accountIndex: 0, addressIndex: i });
}

/** Buyer `i` is `m/44'/60'/1'/0/i`, so changing the owner count never moves a buyer's address. */
export function buyerAccount(mnemonic: string, i: number): HDAccount {
  return mnemonicToAccount(mnemonic, { accountIndex: 1, addressIndex: i });
}

/** Reads a `--name value` flag as a positive integer. */
export function flag(name: string, fallback: number): number {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? fallback : Number(process.argv[index + 1]);
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`--${name} must be a whole number`);
  return value;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
