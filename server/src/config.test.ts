import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, loadConfig } from "./config.ts";

const valid = {
  RPC_URL: "https://rpc.example",
  AGENT_PRIVATE_KEY: `0x${"ab".repeat(32)}`,
  VAULT: "vault.rollover.eth",
  UPSTREAM_BASE_URL: "http://localhost:11434/v1",
  UPSTREAM_MODEL: "qwen2.5:0.5b",
};

test("loads a complete env and applies defaults", () => {
  const config = loadConfig(valid);
  assert.deepEqual(config.vault, { kind: "ens", name: "vault.rollover.eth" });
  assert.equal(config.upstream.apiKey, "");
  assert.equal(config.listPricePerUnit, 10_000n);
  assert.equal(config.port, 8787);
});

test("accepts a raw vault address", () => {
  const address = "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238";
  assert.deepEqual(loadConfig({ ...valid, VAULT: address }).vault, { kind: "address", address });
});

test("reports every missing variable at once", () => {
  assert.throws(
    () => loadConfig({ RPC_URL: "https://rpc.example" }),
    (error: unknown) =>
      error instanceof ConfigError &&
      ["AGENT_PRIVATE_KEY", "VAULT", "UPSTREAM_BASE_URL", "UPSTREAM_MODEL"].every((name) =>
        error.issues.some((issue) => issue.startsWith(name)),
      ),
  );
});

test("rejects malformed values", () => {
  assert.throws(
    () => loadConfig({ ...valid, AGENT_PRIVATE_KEY: "abc", VAULT: "vault", PORT: "-1", LIST_PRICE_PER_UNIT: "0.01" }),
    (error: unknown) => error instanceof ConfigError && error.issues.length === 4,
  );
});
