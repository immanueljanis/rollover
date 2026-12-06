import assert from "node:assert/strict";
import { test } from "node:test";
import { decide, ownerDemand, spendReport } from "./policy.ts";

const limits = { listPrice: 10_000, maxPrice: 9_000, budget: 200_000 };

test("vault is cheaper: list 0.010, max 0.009, quote 0.007 buys", () => {
  assert.equal(decide(7_000, 0, limits), "buy");
});

test("quote above the buyer maximum is skipped", () => {
  assert.equal(decide(9_500, 0, limits), "above-max");
});

test("quote at or above list price is skipped", () => {
  assert.equal(decide(10_000, 0, { ...limits, maxPrice: 20_000 }), "above-list");
});

test("budget is enforced before signing", () => {
  assert.equal(decide(7_000, 196_000, limits), "budget");
  assert.equal(decide(7_000, 193_000, limits), "buy");
});

test("savings report: 20 purchases at 0.007 against 0.010 list", () => {
  const report = spendReport(Array(20).fill(7_000), 10_000, 0, 20);
  assert.deepEqual(report, { bought: 20, paid: 140_000, atListPrice: 200_000, saved: 60_000, skipped: 0, complete: true });
});

test("owner demand repeats a burst every fourth epoch", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 7].map((epoch) => ownerDemand(epoch, 2, 6)), [2, 2, 2, 8, 2, 8]);
});
