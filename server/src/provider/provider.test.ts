import assert from "node:assert/strict";
import { test } from "node:test";
import { Provider } from "./provider.ts";
import { QuotaLedger } from "./ledger.ts";
import type { Upstream } from "./upstream.ts";

const HOLDER = "0x00000000000000000000000000000000000000aa";
const clock = { genesis: 0, length: 60 };

function fakeChain(units: number) {
  const state = { now: 7 * 60 + 5 };
  return { state, chain: { clock, now: () => state.now, capUnits: async () => units } };
}

const ok: Upstream = async () => ({ status: 200, body: { choices: [{ message: { content: "hi" } }] } });

test("holder quota: 10 CAP at 10 units per token gives 100 requests", async () => {
  const { chain } = fakeChain(100);
  const provider = new Provider(chain, ok, 10_000);
  for (let i = 0; i < 100; i++) assert.equal((await provider.complete(HOLDER, {})).status, 200);
  const refused = await provider.complete(HOLDER, {});
  assert.equal(refused.status, 429);
  assert.equal(refused.retryAfter, 55);
});

test("expiry: 60 of 100 used in epoch 7, epoch 8 starts at 100 and 40 expire", async () => {
  const { state, chain } = fakeChain(100);
  const provider = new Provider(chain, ok, 10_000);
  for (let i = 0; i < 60; i++) await provider.complete(HOLDER, {});
  state.now = 8 * 60 + 1;
  await provider.complete(HOLDER, {});
  assert.deepEqual(provider.ledger.usage(8, HOLDER), { quota: 100, used: 1 });
  assert.equal(provider.ledger.expired(7, 8).get(HOLDER), 40);
});

test("a failed upstream call does not use a unit", async () => {
  const { chain } = fakeChain(1);
  const provider = new Provider(chain, async () => ({ status: 500, body: {} }), 10_000);
  assert.equal((await provider.complete(HOLDER, {})).status, 500);
  assert.deepEqual(provider.ledger.usage(7, HOLDER), { quota: 1, used: 0 });
});

test("an upstream rate limit is a 503, so it is never mistaken for an exhausted quota", async () => {
  const { chain } = fakeChain(5);
  const provider = new Provider(chain, async () => ({ status: 429, body: {} }), 10_000);
  const reply = await provider.complete(HOLDER, {});
  assert.equal(reply.status, 503);
  assert.equal(reply.retryAfter, undefined);
});

test("expired is empty while the epoch is still open", () => {
  const ledger = new QuotaLedger();
  ledger.open(3, HOLDER, 10);
  assert.equal(ledger.expired(3, 3).size, 0);
});
