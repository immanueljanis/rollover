import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { toHex, type Hex } from "viem";
import type { HDAccount } from "viem/accounts";
import {
  PAYMENT_HEADER,
  RECEIVE_WITH_AUTHORIZATION_TYPES,
  encodePayment,
  usdcDomain,
  type Quote,
} from "@rollover/core";
import { sleep, type SimContext } from "./context.ts";
import { DOCUMENTS } from "./docs.ts";
import { decide, spendReport, type BuyerLimits, type SpendReport } from "./policy.ts";

/** Pause between one buyer's requests, which keeps all agents together under the upstream's rate limit. */
const PACE_MS = 6_000;
/** A signed authorization stays valid this long, enough for the gateway's batch settlement. */
const AUTHORIZATION_TTL = 3_600;
/** A buyer gives up on its task after this long without finishing it. */
const RUN_LIMIT_MS = 15 * 60_000;

interface Result {
  readonly document: number;
  readonly summary: string;
  readonly price: number;
}

function chatRequest(document: string) {
  return {
    messages: [
      { role: "system", content: "Summarize the note in one sentence of at most 25 words." },
      { role: "user", content: document },
    ],
    max_tokens: 80,
  };
}

async function signPayment(account: HDAccount, quote: Quote): Promise<string> {
  const validBefore = Math.floor(Date.now() / 1000) + AUTHORIZATION_TTL;
  const nonce = toHex(randomBytes(32)) as Hex;
  const signature = await account.signTypedData({
    domain: usdcDomain(quote.asset),
    types: RECEIVE_WITH_AUTHORIZATION_TYPES,
    primaryType: "ReceiveWithAuthorization",
    message: {
      from: account.address,
      to: quote.payTo,
      value: BigInt(quote.pricePerUnit),
      validAfter: 0n,
      validBefore: BigInt(validBefore),
      nonce,
    },
  });
  return encodePayment({
    epoch: quote.epoch,
    authorization: {
      from: account.address,
      to: quote.payTo,
      value: String(quote.pricePerUnit),
      validAfter: "0",
      validBefore: String(validBefore),
      nonce,
    },
    signature,
  });
}

/**
 * Runs one buyer agent's task: one paid completion per document, bought only when the vault's quote is below the
 * provider list price and the agent's maximum, within the budget. Sold-out epochs and expensive quotes are waited
 * out, since the price falls toward the reset. Writes the results and prints the spend report.
 */
export async function runBuyer(ctx: SimContext, account: HDAccount, name: string, limits: Omit<BuyerLimits, "listPrice">): Promise<SpendReport> {
  const pricing = (await (await fetch(`${ctx.gatewayUrl}/pricing`)).json()) as { listPricePerUnit: number };
  const full: BuyerLimits = { ...limits, listPrice: pricing.listPricePerUnit };
  const results: Result[] = [];
  const prices: number[] = [];
  let skipped = 0;
  const started = Date.now();
  const url = `${ctx.gatewayUrl}/v1/chat/completions`;
  const post = (headers: Record<string, string>, document: string) =>
    fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(chatRequest(document)) });

  for (let index = 0; index < DOCUMENTS.length && Date.now() - started < RUN_LIMIT_MS; ) {
    const unpaid = await post({}, DOCUMENTS[index]);
    if (unpaid.status !== 402) {
      console.log(`[${name}] expected 402, got ${unpaid.status}; retrying`);
      await sleep(PACE_MS);
      continue;
    }
    const { quote } = (await unpaid.json()) as { quote: Quote };
    const decision = decide(quote.pricePerUnit, prices.reduce((a, b) => a + b, 0), full);
    if (decision === "budget") {
      console.log(`[${name}] budget reached; task partially complete`);
      break;
    }
    if (decision !== "buy") {
      skipped += 1;
      console.log(`[${name}] skip doc ${index}: quote ${quote.pricePerUnit} is ${decision}`);
      await sleep(PACE_MS);
      continue;
    }
    const paid = await post({ [PAYMENT_HEADER]: await signPayment(account, quote) }, DOCUMENTS[index]);
    const body = (await paid.json().catch(() => ({}))) as { choices?: { message?: { content?: string } }[]; error?: unknown };
    if (paid.status === 200) {
      const summary = body.choices?.[0]?.message?.content?.trim() ?? "";
      results.push({ document: index, summary, price: quote.pricePerUnit });
      prices.push(quote.pricePerUnit);
      console.log(`[${name}] doc ${index} bought at ${quote.pricePerUnit}: ${summary.slice(0, 70)}`);
      index += 1;
    } else {
      console.log(`[${name}] doc ${index} not served (${paid.status}): ${JSON.stringify(body.error ?? body).slice(0, 120)}`);
    }
    await sleep(PACE_MS);
  }

  const report = spendReport(prices, full.listPrice, skipped, DOCUMENTS.length);
  await mkdir("results", { recursive: true });
  await writeFile(`results/${name}.json`, JSON.stringify({ buyer: account.address, report, results }, null, 2));
  console.log(`[${name}] report ${JSON.stringify(report)}`);
  return report;
}
