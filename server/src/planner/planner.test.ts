import assert from "node:assert/strict";
import { test } from "node:test";
import { ContractFunctionExecutionError, ContractFunctionRevertedError, encodeErrorResult, type Address } from "viem";
import { vaultAbi } from "@rollover/core";
import type { Mined } from "../chain.ts";
import { Gateway } from "../gateway/gateway.ts";
import { Settler } from "../gateway/settler.ts";
import { Planner, revertReason, type PlannerChain } from "./planner.ts";

const VAULT: Address = "0x00000000000000000000000000000000000000f1";
const OWNER: Address = "0x00000000000000000000000000000000000000a1";

function reverted(errorName: "OverReserve" | "BelowFloor" | "EpochTooFar"): Error {
  const cause = new ContractFunctionRevertedError({
    abi: vaultAbi,
    data: encodeErrorResult({ abi: vaultAbi, errorName }),
    functionName: "openWindow",
  });
  return new ContractFunctionExecutionError(cause, { abi: vaultAbi, functionName: "openWindow", args: [] });
}

function setup(firstWrite: () => Mined, overrides: Partial<PlannerChain> = {}) {
  const writes: { functionName: string; args: readonly unknown[]; gas?: bigint }[] = [];
  const chain: PlannerChain = {
    vault: VAULT,
    clock: { genesis: 0, length: 60 },
    now: () => 5 * 60 + 40,
    window: async () => ({ opened: false, capacity: 0, reserve: 0, sellable: 0, sold: 0, floor: 5_000 }),
    capacity: async () => 100,
    shares: async () => 100n,
    totalShares: async () => 100n,
    usdcBalance: async () => 0n,
    minReserveBps: async () => 4_000,
    floor: async () => 5_000,
    owners: async () => [OWNER],
    chainEpoch: async () => 5,
    write: async (functionName, args, gas) => {
      writes.push({ functionName, args, gas });
      return writes.length === 1 ? firstWrite() : { hash: `0x0${writes.length}`, reverted: false };
    },
    ...overrides,
  };
  const settler = new Settler({ chainEpoch: async () => 5, write: async () => ({ hash: "0x01", reverted: false }) });
  const gateway = new Gateway(
    { ...chain, usdc: VAULT, authorizationUsed: async () => false },
    async () => ({ status: 200, body: {} }),
    settler,
    10_000,
  );
  return { writes, gateway, planner: new Planner(chain, gateway, 10_000) };
}

test("revert reasons are the vault's custom error names", () => {
  assert.equal(revertReason(reverted("OverReserve")), "OverReserve");
});

test("agent recovers from OverReserve with the policy minimum reserve in the same epoch", async () => {
  const { writes, planner } = setup(() => {
    throw reverted("OverReserve");
  });
  await planner.tick();
  const current = writes.filter((write) => write.args[0] === 5n);
  assert.equal(current.length, 2);
  assert.deepEqual(current[1].args, [5n, 40n, 60n, 8_000n]);
  assert.equal(planner.rejections[0].reason, "OverReserve");
});

test("a new owner without history is forecast at the full allowance, so nothing is sellable", async () => {
  const { writes, gateway, planner } = setup(() => ({ hash: "0x01", reverted: false }));
  await planner.tick();
  assert.deepEqual(writes[0].args, [5n, 100n, 0n, 8_000n]);
  assert.equal(gateway.metrics().find((record) => record.epoch === 6)?.forecast, 100);
});

test("the scripted rejection mode mines one over-reserve and one below-floor window", async () => {
  const { writes, planner } = setup(() => ({ hash: "0x0a", reverted: true }));
  planner.requestRejectionDemo();
  await planner.tick();
  const scripted = writes.filter((write) => write.gas !== undefined);
  assert.equal(scripted.length, 2);
  assert.deepEqual(scripted[0].args, [5n, 39n, 61n, 5_000n]);
  assert.deepEqual(scripted[1].args, [5n, 40n, 60n, 4_999n]);
});

test("the next window opens early in the epoch once the chain has reached it, and compounding waits for mid-epoch", async () => {
  let chainEpoch = 4;
  const { writes, planner } = setup(() => ({ hash: "0x01", reverted: false }), {
    now: () => 5 * 60 + 5,
    chainEpoch: async () => chainEpoch,
    usdcBalance: async () => 1n,
  });
  await planner.tick();
  assert.deepEqual(writes.map((write) => write.args[0]), [5n]);
  chainEpoch = 5;
  await planner.tick();
  assert.deepEqual(writes.map((write) => write.args[0]), [5n, 6n]);
  assert.equal(writes.filter((write) => write.functionName === "compound").length, 0);
});

test("a next window refused as EpochTooFar is tried again on a later tick, so its epoch still gets a window", async () => {
  const { writes, planner } = setup(
    () => {
      throw reverted("EpochTooFar");
    },
    { window: async (epoch) => ({ opened: epoch === 5, capacity: 100, reserve: 40, sellable: 60, sold: 0, floor: 5_000 }) },
  );
  await planner.tick();
  await planner.tick();
  assert.deepEqual(writes.map((write) => write.args[0]), [6n, 6n]);
  assert.equal(planner.rejections.length, 0);
});
