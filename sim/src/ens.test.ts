import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeFunctionData, parseAbi } from "viem";
import { parentOf, setterCalls, TEXT_KEYS, vaultRecords } from "./ens.ts";

const VAULT = "0x3a0Ed69808b40025fD50888E4d131F31F1558f5e";
const setters = parseAbi([
  "function setAddress(bytes name, uint256 coinType, bytes addressBytes)",
  "function setText(bytes name, string key, string value)",
]);

test("vault records carry the five D11 keys with on-chain values as decimal strings", () => {
  const record = vaultRecords("vault.rollover.eth", VAULT, "https://gw.example", "mock", 60n, 5_000n);
  assert.deepEqual(Object.keys(record.texts!), [...TEXT_KEYS]);
  assert.equal(record.texts!["rollover.epoch"], "60");
  assert.equal(record.texts!["rollover.floor"], "5000");
  assert.equal(record.texts!["rollover.lstoken"], VAULT);
});

test("setters take the DNS-encoded full name and ETH coin type 60, address first", () => {
  const calls = setterCalls([{ name: "vault.rollover.eth", address: VAULT, texts: { url: "https://gw.example" } }]);
  assert.equal(calls.length, 2);
  const address = decodeFunctionData({ abi: setters, data: calls[0]! });
  assert.equal(address.functionName, "setAddress");
  assert.deepEqual(address.args, ["0x057661756c7408726f6c6c6f7665720365746800", 60n, VAULT.toLowerCase()]);
  const text = decodeFunctionData({ abi: setters, data: calls[1]! });
  assert.deepEqual(text.args, ["0x057661756c7408726f6c6c6f7665720365746800", "url", "https://gw.example"]);
});

test("agent and buyer names sit under the vault name's parent", () => {
  assert.equal(parentOf("vault.rollover.eth"), "rollover.eth");
  assert.throws(() => parentOf("eth"));
});
