import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { MAX_RETRY_WAIT_MS, RATE_LIMIT_RETRIES, openAiUpstream, retryWait } from "./upstream.ts";

const realFetch = globalThis.fetch;
const settings = { baseUrl: "https://upstream.test/v1", apiKey: "test", model: "test-model" };

afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Replaces `fetch` with a queue of canned replies and records every request body. */
function fakeFetch(replies: { status: number; retryAfter?: string }[]) {
  const bodies: Record<string, unknown>[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    const reply = replies[Math.min(bodies.length - 1, replies.length - 1)];
    const headers = reply.retryAfter === undefined ? undefined : { "retry-after": reply.retryAfter };
    return new Response(JSON.stringify({ status: reply.status }), { status: reply.status, headers });
  }) as typeof fetch;
  return bodies;
}

test("an upstream rate limit is retried after its retry-after, so a burst of owner requests is still served", async () => {
  const bodies = fakeFetch([{ status: 429, retryAfter: "2" }, { status: 429 }, { status: 200 }]);
  const waits: number[] = [];
  const upstream = openAiUpstream(settings, async (ms) => void waits.push(ms));
  const reply = await upstream({ messages: [], max_tokens: 80 });
  assert.equal(reply.status, 200);
  assert.equal(bodies.length, 3);
  assert.deepEqual(waits, [2_000, 1_000]);
  assert.equal(bodies[2].model, "test-model");
});

test("a rate limit that does not clear is passed on after the last retry", async () => {
  const bodies = fakeFetch([{ status: 429, retryAfter: "1" }]);
  const upstream = openAiUpstream(settings, async () => {});
  const reply = await upstream({ messages: [] });
  assert.equal(reply.status, 429);
  assert.equal(bodies.length, RATE_LIMIT_RETRIES + 1);
});

test("other errors are not retried", async () => {
  const bodies = fakeFetch([{ status: 500 }]);
  const reply = await openAiUpstream(settings, async () => {})({ messages: [] });
  assert.equal(reply.status, 500);
  assert.equal(bodies.length, 1);
});

test("the wait follows retry-after in seconds, is capped, and defaults to one second", () => {
  assert.equal(retryWait("0.5"), 500);
  assert.equal(retryWait("120"), MAX_RETRY_WAIT_MS);
  assert.equal(retryWait(null), 1_000);
  assert.equal(retryWait("soon"), 1_000);
});
