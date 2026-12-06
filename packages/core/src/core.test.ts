import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canSellUnit,
  decodePayment,
  encodePayment,
  epochAt,
  forecastOwner,
  ownerAllowance,
  priceAt,
  proposeWindow,
  secondsUntilReset,
  startPrice,
  type Payment,
} from "./index.ts";

const clock = { genesis: 1_000, length: 60 };
const curve = { listPrice: 10_000, floor: 5_000, startDiscountBps: 2_000, alpha: 0.5 };

test("epoch math matches the vault", () => {
  assert.equal(epochAt(clock, 1_000), 0);
  assert.equal(epochAt(clock, 1_059), 0);
  assert.equal(epochAt(clock, 1_060), 1);
  assert.equal(secondsUntilReset(clock, 1_075), 45);
});

test("price starts under list, falls near reset, never under the floor", () => {
  assert.equal(startPrice(curve), 8_000);
  assert.equal(priceAt(curve, 0, 60), 8_000);
  const nearReset = priceAt(curve, 57, 60);
  assert.ok(nearReset < priceAt(curve, 0, 60));
  assert.ok(nearReset >= curve.floor);
  assert.equal(priceAt({ ...curve, floor: 9_000 }, 0, 60), 9_000);
});

test("reserve held back from buyers: capacity 100, reserve 55, owners used 20, sold 25", () => {
  assert.equal(canSellUnit({ capacity: 100, reserve: 55, sellable: 45, ownerUsed: 20, sold: 25 }), true);
});

test("buyers stop at sellable", () => {
  assert.equal(canSellUnit({ capacity: 100, reserve: 55, sellable: 45, ownerUsed: 20, sold: 45 }), false);
});

test("owner demand above reserve stops sales", () => {
  assert.equal(canSellUnit({ capacity: 100, reserve: 55, sellable: 45, ownerUsed: 60, sold: 10 }), false);
});

test("owner allowance is capacity times share", () => {
  assert.equal(ownerAllowance(100, 40n, 100n), 40);
  assert.equal(ownerAllowance(100, 1n, 0n), 0);
});

test("forecast uses P90, not the mean", () => {
  assert.equal(forecastOwner([8, 10, 12, 9, 30], 50), 30);
  assert.equal(forecastOwner([], 50), 50);
});

test("reserve proposal follows the policy minimum and the capacity cap", () => {
  assert.deepEqual(proposeWindow(100, 4_000, [10, 15]), { reserve: 40, sellable: 60 });
  assert.deepEqual(proposeWindow(100, 4_000, [70, 60]), { reserve: 100, sellable: 0 });
});

test("payment header round-trips and rejects garbage", () => {
  const payment: Payment = {
    epoch: 3,
    authorization: { from: "0x1", to: "0x2", value: "7000", validAfter: "0", validBefore: "99", nonce: "0x3" },
    signature: "0x4",
  };
  assert.deepEqual(decodePayment(encodePayment(payment)), payment);
  assert.equal(decodePayment("not-base64-json"), undefined);
});
