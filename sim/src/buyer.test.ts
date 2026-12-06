import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { afterEach, mock, test } from "node:test";
import { decodePayment, NETWORK, PAYMENT_HEADER, type Quote } from "@rollover/core";
import { runBuyer } from "./buyer.ts";
import { buyerAccount, type SimContext } from "./context.ts";

const NAME = "test-buyer";
const VAULT_NAME = "vault.rollover.eth";
const EPOCH_NAME = `7.${VAULT_NAME}`;
const LIMITS = { maxPrice: 9_000, budget: 200_000 };
const ACCOUNT = buyerAccount("test test test test test test test test test test test junk", 0);
const CTX = { gatewayUrl: "http://gw.test", vaultName: VAULT_NAME, byAddress: false } as SimContext;

function quote(pricePerUnit: number): Quote {
  return {
    scheme: "rollover-eip3009",
    network: NETWORK,
    asset: "0x0000000000000000000000000000000000000001",
    payTo: "0x0000000000000000000000000000000000000002",
    epoch: 7,
    units: 1,
    pricePerUnit,
    expiresAt: 0,
  };
}

/** A fake gateway quoting `prices` in turn (the last one repeats) and serving every paid request; returns the values paid. */
function fakeGateway(prices: number[]): string[] {
  const paid: string[] = [];
  mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    if (url.endsWith("/pricing")) return Response.json({ listPricePerUnit: 10_000 });
    const header = (init?.headers as Record<string, string>)[PAYMENT_HEADER];
    if (!header) return Response.json({ quote: quote(prices.length > 1 ? prices.shift()! : prices[0]!) }, { status: 402 });
    paid.push(decodePayment(header)!.authorization.value);
    return Response.json({ choices: [{ message: { content: "ok" } }] });
  });
  return paid;
}

/** A fake ENS text reader over `records`; every read name is kept in `reads`. */
function fakeEns(records: Record<string, string>) {
  const reads: string[] = [];
  const readText = async (name: string, key: string) => {
    assert.equal(key, "rollover.price");
    reads.push(name);
    return records[name] ?? "";
  };
  return { reads, readText };
}

function logs() {
  return mock.method(console, "log", () => {});
}

const noPause = async () => {};

afterEach(async () => {
  mock.restoreAll();
  await rm(`results/${NAME}.json`, { force: true });
});

test("honest quote at the on-chain price is paid", async () => {
  const paid = fakeGateway([7_000]);
  const ens = fakeEns({ [VAULT_NAME]: "7000", [EPOCH_NAME]: "7000" });
  logs();
  const report = await runBuyer(CTX, ACCOUNT, NAME, LIMITS, ens.readText, noPause);
  assert.equal(report.bought, 20);
  assert.equal(report.refusedAboveChain, 0);
  assert.ok(paid.every((value) => value === "7000"));
});

test("quote above the on-chain price on two reads is refused, counted and not paid", async () => {
  const paid = fakeGateway([8_000, 7_000]);
  const ens = fakeEns({ [VAULT_NAME]: "7000", [EPOCH_NAME]: "7000" });
  const log = logs();
  const report = await runBuyer(CTX, ACCOUNT, NAME, LIMITS, ens.readText, noPause);
  assert.equal(report.refusedAboveChain, 1);
  assert.equal(report.bought, 20);
  assert.ok(!paid.includes("8000"));
  assert.deepEqual(ens.reads.slice(0, 3), [VAULT_NAME, EPOCH_NAME, EPOCH_NAME]);
  assert.ok(log.mock.calls.some((call) => call.arguments[0] === `[${NAME}] quote 8000 above on-chain price 7000; not paying`));
});

test("quote above a first read but not the second is paid", async () => {
  const paid = fakeGateway([8_000]);
  const prices = ["7000", "8000"];
  logs();
  const readText = async (name: string) => (name === VAULT_NAME ? "7000" : (prices.shift() ?? "8000"));
  const report = await runBuyer(CTX, ACCOUNT, NAME, LIMITS, readText, noPause);
  assert.equal(report.refusedAboveChain, 0);
  assert.equal(paid[0], "8000");
});

test("empty on-chain price of the quote's epoch passes", async () => {
  const paid = fakeGateway([8_000]);
  const ens = fakeEns({ [VAULT_NAME]: "7000" });
  logs();
  const report = await runBuyer(CTX, ACCOUNT, NAME, LIMITS, ens.readText, noPause);
  assert.equal(report.refusedAboveChain, 0);
  assert.equal(report.bought, 20);
  assert.ok(paid.every((value) => value === "8000"));
});

test("check is off when the vault name has no live price", async () => {
  const paid = fakeGateway([8_000]);
  const ens = fakeEns({ [EPOCH_NAME]: "7000" });
  const log = logs();
  const report = await runBuyer(CTX, ACCOUNT, NAME, LIMITS, ens.readText, noPause);
  assert.equal(report.refusedAboveChain, 0);
  assert.equal(paid.length, 20);
  assert.deepEqual(ens.reads, [VAULT_NAME]);
  assert.ok(log.mock.calls.some((call) => call.arguments[0] === `[${NAME}] ENS live price not available; on-chain quote check off`));
});

test("check is off when the vault is configured by address", async () => {
  const paid = fakeGateway([8_000]);
  const ens = fakeEns({ [VAULT_NAME]: "7000", [EPOCH_NAME]: "7000" });
  logs();
  const report = await runBuyer({ ...CTX, byAddress: true }, ACCOUNT, NAME, LIMITS, ens.readText, noPause);
  assert.equal(report.refusedAboveChain, 0);
  assert.equal(paid.length, 20);
  assert.deepEqual(ens.reads, []);
});
