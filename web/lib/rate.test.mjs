import assert from "node:assert/strict";
import { test } from "node:test";
import { rateHistory, toAssets } from "./rate.ts";

const OFFSET = 6;
const SHARE = 10n ** 24n;
const CAP = 10n ** 18n;

/** Replays deposits and compounds forward the way the vault mints shares; returns the flows and final totals. */
function replay(steps) {
  let assets = 0n;
  let supply = 0n;
  const flows = steps.map(([kind, amount]) => {
    const shares = kind === "deposit" ? (amount * (supply + 10n ** BigInt(OFFSET))) / (assets + 1n) : 0n;
    assets += amount;
    supply += shares;
    return { kind, assets: amount, shares };
  });
  return { flows, totals: { assets, supply } };
}

test("three compounds raise the rate from 1.000 to 1.031 (spec scenario)", () => {
  const { flows, totals } = replay([
    ["deposit", 1_000n * CAP],
    ["compound", 10n * CAP],
    ["compound", 10n * CAP],
    ["compound", 11n * CAP],
  ]);
  const rates = rateHistory(flows, totals, SHARE, OFFSET).map((point) => Number(point.rate) / 1e18);
  assert.deepEqual(rates.map((rate) => rate.toFixed(3)), ["1.000", "1.010", "1.020", "1.031"]);
  assert.equal(((rates[3] / rates[0] - 1) * 100).toFixed(1), "3.1");
});

test("first deposit is exactly 1.0 and the newest point equals convertToAssets", () => {
  const { flows, totals } = replay([
    ["deposit", 250n * CAP],
    ["compound", 3n * CAP],
    ["deposit", 40n * CAP],
  ]);
  const points = rateHistory(flows, totals, SHARE, OFFSET);
  assert.equal(points[0].rate, CAP);
  assert.equal(points.at(-1).rate, toAssets(SHARE, totals.assets, totals.supply, OFFSET));
});
