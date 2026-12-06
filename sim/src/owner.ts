import { epochAt, epochStart, ownerAuthMessage, OWNER_AUTH_HEADER, vaultAbi, tokenAbi } from "@rollover/core";
import { createWalletClient, http, type Address } from "viem";
import type { HDAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { sleep, type SimContext } from "./context.ts";
import { DOCUMENTS } from "./docs.ts";
import { ownerDemand } from "./policy.ts";

/** Each owner's load: a base number of requests per epoch and an extra burst every fourth epoch (task 10.4). */
const PATTERNS = [
  { base: 2, burst: 6 },
  { base: 4, burst: 8 },
  { base: 3, burst: 5 },
];
/** Owners send their requests inside the first part of the epoch, spaced out. */
const ACTIVE_SECONDS = 40;

async function ownerHeader(account: HDAccount): Promise<string> {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = await account.signMessage({ message: ownerAuthMessage(timestamp) });
  return `${account.address}:${timestamp}:${signature}`;
}

/** Sends `owner`'s requests for one epoch; returns how many were served. */
async function useEpoch(ctx: SimContext, owner: HDAccount, name: string, units: number): Promise<number> {
  let served = 0;
  for (let i = 0; i < units; i++) {
    const response = await fetch(`${ctx.gatewayUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", [OWNER_AUTH_HEADER]: await ownerHeader(owner) },
      body: JSON.stringify({ messages: [{ role: "user", content: `In five words: ${DOCUMENTS[i % DOCUMENTS.length]}` }], max_tokens: 20 }),
    });
    if (response.status === 200) served += 1;
    else console.log(`[${name}] request ${i + 1}/${units} refused: ${response.status}`);
    await sleep(Math.floor((ACTIVE_SECONDS * 1000) / Math.max(units, 1)));
  }
  return served;
}

/** Runs every owner simulator for `epochs` epochs, each following its pattern, all in parallel. */
export async function runOwners(ctx: SimContext, owners: readonly HDAccount[], epochs: number): Promise<void> {
  const [genesis, length] = await Promise.all([
    ctx.client.readContract({ address: ctx.vault, abi: vaultAbi, functionName: "genesis" }),
    ctx.client.readContract({ address: ctx.vault, abi: vaultAbi, functionName: "epochLength" }),
  ]);
  const clock = { genesis: Number(genesis), length: Number(length) };
  const first = epochAt(clock, Math.floor(Date.now() / 1000)) + 1;
  for (let epoch = first; epoch < first + epochs; epoch++) {
    const wait = epochStart(clock, epoch) * 1000 - Date.now();
    if (wait > 0) await sleep(wait + 2_000);
    const served = await Promise.all(
      owners.map((owner, i) => {
        const pattern = PATTERNS[i % PATTERNS.length];
        return useEpoch(ctx, owner, `owner${i}`, ownerDemand(epoch, pattern.base, pattern.burst));
      }),
    );
    console.log(`[owners] epoch ${epoch}: served ${served.join(", ")}`);
  }
}

/** Deposits each owner's whole CAP balance into the vault, so the owner holds `rCAP` (one-time setup). */
export async function depositAll(ctx: SimContext, owners: readonly HDAccount[]): Promise<void> {
  const cap = (await ctx.client.readContract({ address: ctx.vault, abi: vaultAbi, functionName: "asset" })) as Address;
  for (const [i, owner] of owners.entries()) {
    const balance = await ctx.client.readContract({ address: cap, abi: tokenAbi, functionName: "balanceOf", args: [owner.address] });
    if (balance === 0n) {
      console.log(`[owner${i}] ${owner.address} holds no CAP; ask the admin to mint some first`);
      continue;
    }
    const wallet = createWalletClient({ account: owner, chain: sepolia, transport: http(ctx.rpcUrl) });
    const approve = await wallet.writeContract({ address: cap, abi: tokenAbi, functionName: "approve", args: [ctx.vault, balance] });
    await ctx.client.waitForTransactionReceipt({ hash: approve });
    const deposit = await wallet.writeContract({ address: ctx.vault, abi: vaultAbi, functionName: "deposit", args: [balance, owner.address] });
    const receipt = await ctx.client.waitForTransactionReceipt({ hash: deposit });
    console.log(`[owner${i}] deposited ${balance} CAP: ${receipt.status} ${deposit}`);
  }
}
