import assert from "node:assert/strict";
import { test } from "node:test";
import { privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";
import { RECEIVE_WITH_AUTHORIZATION_TYPES, encodePayment, usdcDomain, type Payment, type Quote } from "@rollover/core";
import type { WindowState } from "../chain.ts";
import { Gateway, type Complete } from "./gateway.ts";
import { Settler } from "./settler.ts";

const VAULT: Address = "0x00000000000000000000000000000000000000f1";
const USDC: Address = "0x00000000000000000000000000000000000000c1";
const OWNER: Address = "0x00000000000000000000000000000000000000a1";
const buyer = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const clock = { genesis: 0, length: 60 };

function setup(window: Partial<WindowState>, complete: Complete = async () => ({ status: 200, body: { ok: true } })) {
  const state = { now: 10 * 60 + 6 };
  const reader = {
    vault: VAULT,
    usdc: USDC,
    clock,
    now: () => state.now,
    window: async () => ({ opened: true, capacity: 100, reserve: 55, sellable: 45, sold: 0, floor: 5_000, ...window }),
    capacity: async () => 100,
    shares: async (owner: Address) => (owner.toLowerCase() === OWNER ? 40n : 0n),
    totalShares: async () => 100n,
    usdcBalance: async () => 1_000_000n,
    authorizationUsed: async () => false,
    floor: async () => 5_000,
  };
  const settler = new Settler({
    chainEpoch: async () => 10,
    write: async () => ({ hash: "0x01", reverted: false }),
  });
  return { state, settler, gateway: new Gateway(reader, complete, settler, 10_000) };
}

async function pay(quote: Quote, value = quote.pricePerUnit, nonceByte = 1): Promise<string> {
  const authorization = {
    from: buyer.address,
    to: quote.payTo,
    value: String(value),
    validAfter: "0",
    validBefore: String(quote.expiresAt + 600),
    nonce: `0x${String(nonceByte).padStart(64, "0")}` as `0x${string}`,
  };
  const signature = await buyer.signTypedData({
    domain: usdcDomain(USDC),
    types: RECEIVE_WITH_AUTHORIZATION_TYPES,
    primaryType: "ReceiveWithAuthorization",
    message: {
      ...authorization,
      value: BigInt(authorization.value),
      validAfter: 0n,
      validBefore: BigInt(authorization.validBefore),
    },
  });
  const payment: Payment = { epoch: quote.epoch, authorization, signature };
  return encodePayment(payment);
}

test("owner within allowance is served at no charge", async () => {
  const { gateway } = setup({});
  for (let i = 0; i < 10; i++) await gateway.ownerRequest(OWNER, {});
  const reply = await gateway.ownerRequest(OWNER, {});
  assert.equal(reply.status, 200);
  assert.equal(gateway.metrics()[0].ownerUsed, 11);
});

test("owner beyond allowance gets 429", async () => {
  const { gateway } = setup({});
  for (let i = 0; i < 40; i++) assert.equal((await gateway.ownerRequest(OWNER, {})).status, 200);
  assert.equal((await gateway.ownerRequest(OWNER, {})).status, 429);
});

test("unpaid buyer request gets 402 with the vault as recipient", async () => {
  const { gateway } = setup({});
  const reply = await gateway.buyerRequest(undefined, {});
  assert.equal(reply.status, 402);
  assert.equal((reply.body as { quote: Quote }).quote.payTo, VAULT);
});

test("paid request is served and queued for settlement", async () => {
  const { gateway, settler } = setup({});
  const { quote } = await gateway.quote();
  const reply = await gateway.buyerRequest(await pay(quote), {});
  assert.equal(reply.status, 200);
  assert.equal(settler.queued, 1);
  assert.equal(gateway.metrics()[0].sold, 1);
  assert.equal(gateway.metrics()[0].revenue, quote.pricePerUnit);
  await settler.flush();
  assert.equal(settler.settled.length, 1);
});

test("upstream failure returns an error and settles nothing", async () => {
  const { gateway, settler } = setup({}, async () => ({ status: 500, body: {} }));
  const { quote } = await gateway.quote();
  const reply = await gateway.buyerRequest(await pay(quote), {});
  assert.equal(reply.status, 502);
  assert.equal(settler.queued, 0);
  assert.equal(gateway.metrics()[0].sold, 0);
});

test("underpaid authorization gets a fresh 402 and is not served", async () => {
  let served = 0;
  const { gateway, settler } = setup({}, async () => ((served += 1), { status: 200, body: {} }));
  const { quote } = await gateway.quote();
  const reply = await gateway.buyerRequest(await pay(quote, quote.pricePerUnit - 1), {});
  assert.equal(reply.status, 402);
  assert.equal(served, 0);
  assert.equal(settler.queued, 0);
});

test("a payment signed by someone other than the payer is refused", async () => {
  const { gateway, settler } = setup({});
  const { quote } = await gateway.quote();
  const forged = JSON.parse(Buffer.from(await pay(quote), "base64").toString()) as Payment;
  const other = privateKeyToAccount("0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a");
  const header = encodePayment({ ...forged, authorization: { ...forged.authorization, from: other.address } });
  assert.equal((await gateway.buyerRequest(header, {})).status, 402);
  assert.equal(settler.queued, 0);
});

test("a reused authorization is refused", async () => {
  const { gateway } = setup({});
  const { quote } = await gateway.quote();
  const header = await pay(quote);
  assert.equal((await gateway.buyerRequest(header, {})).status, 200);
  assert.equal((await gateway.buyerRequest(header, {})).status, 402);
});

test("buyers get 409 once the window is sold out", async () => {
  const { gateway } = setup({ reserve: 99, sellable: 1 });
  const { quote } = await gateway.quote();
  assert.equal((await gateway.buyerRequest(await pay(quote, quote.pricePerUnit, 1), {})).status, 200);
  const reply = await gateway.buyerRequest(await pay(quote, quote.pricePerUnit, 2), {});
  assert.equal(reply.status, 409);
});

test("before the window opens nothing is sellable", async () => {
  const { gateway } = setup({ opened: false });
  const { quote } = await gateway.quote();
  assert.equal((await gateway.buyerRequest(await pay(quote), {})).status, 409);
});

test("closed epoch reports expired as capacity minus owner use minus sold", async () => {
  const { gateway, state } = setup({});
  for (let i = 0; i < 20; i++) await gateway.ownerRequest(OWNER, {});
  const { quote } = await gateway.quote();
  await gateway.buyerRequest(await pay(quote), {});
  state.now += 60;
  const [record] = gateway.metrics();
  assert.equal(record.closed, true);
  assert.equal(record.expired, 100 - 20 - 1);
  assert.equal(record.baselineExpired, 80);
});
