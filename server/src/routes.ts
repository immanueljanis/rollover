import type { IncomingMessage, ServerResponse } from "node:http";
import type { Address } from "viem";
import { OWNER_AUTH_HEADER, PAYMENT_HEADER } from "@rollover/core";
import { providerKeyHolder, verifyOwnerAuth } from "./gateway/auth.ts";
import type { Gateway, Reply } from "./gateway/gateway.ts";
import type { Settler } from "./gateway/settler.ts";
import type { Planner } from "./planner/planner.ts";
import type { Provider } from "./provider/provider.ts";

/** Everything the HTTP layer serves from; built once in `index.ts`. */
export interface App {
  readonly vault: Address;
  readonly usdc: Address;
  readonly agent: Address;
  readonly provider: Provider;
  readonly gateway: Gateway;
  readonly settler: Settler;
  readonly planner: Planner;
  admin(): Promise<Address>;
  now(): number;
}

const MAX_BODY = 1_000_000;
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": `content-type, authorization, ${PAYMENT_HEADER}, ${OWNER_AUTH_HEADER}`,
  "access-control-expose-headers": "retry-after, x-payment-response",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

/** Returns the request handler: CORS, JSON bodies, and the provider, gateway and planner routes. */
export function createHandler(app: App) {
  return (request: IncomingMessage, response: ServerResponse): void => {
    route(app, request)
      .catch((error: Error) => ({ status: 500, body: { error: error.message.split("\n")[0] } }) as Reply)
      .then((reply) => {
        response.writeHead(reply.status, { "content-type": "application/json", ...CORS, ...reply.headers });
        response.end(reply.status === 204 ? undefined : JSON.stringify(reply.body));
      });
  };
}

async function route(app: App, request: IncomingMessage): Promise<Reply> {
  const path = new URL(request.url ?? "/", "http://localhost").pathname;
  const method = request.method ?? "GET";
  if (method === "OPTIONS") return { status: 204, body: undefined };

  if (method === "GET") {
    if (path === "/health") {
      return { status: 200, body: { ok: true, vault: app.vault, agent: app.agent, epoch: app.gateway.currentEpoch(), queued: app.settler.queued } };
    }
    if (path === "/pricing") return { status: 200, body: app.provider.pricing(app.usdc) };
    if (path === "/quote") return { status: 200, body: await app.gateway.quote() };
    if (path === "/metrics") return { status: 200, body: { epochs: app.gateway.metrics() } };
    const epochMatch = /^\/metrics\/(\d+)$/.exec(path);
    if (epochMatch) {
      const record = app.gateway.metrics().find((entry) => entry.epoch === Number(epochMatch[1]));
      return record ? { status: 200, body: record } : { status: 404, body: { error: "epoch not tracked" } };
    }
    if (path === "/rejections") {
      return { status: 200, body: { rejections: app.planner.rejections.filter((rejection) => rejection.hash) } };
    }
    if (path === "/agent/log") {
      return { status: 200, body: { log: app.planner.log, settled: app.settler.settled, dropped: app.settler.dropped } };
    }
  }

  if (method === "POST") {
    if (path === "/v1/chat/completions") {
      const body = await readJson(request);
      if (!body) return { status: 400, body: { error: "body must be a JSON chat completions request" } };
      const ownerHeader = header(request, OWNER_AUTH_HEADER);
      if (ownerHeader) {
        const auth = await verifyOwnerAuth(ownerHeader, app.now());
        if ("error" in auth) return { status: 401, body: auth };
        return app.gateway.ownerRequest(auth.owner, body);
      }
      return app.gateway.buyerRequest(header(request, PAYMENT_HEADER), body);
    }
    if (path === "/provider/v1/chat/completions") {
      const key = header(request, "authorization")?.replace(/^Bearer\s+/i, "") ?? "";
      const holder = await providerKeyHolder(key);
      if (!holder) return { status: 401, body: { error: "provider key must be a signature of the provider key message" } };
      const body = await readJson(request);
      if (!body) return { status: 400, body: { error: "body must be a JSON chat completions request" } };
      const reply = await app.provider.complete(holder, body);
      return { status: reply.status, body: reply.body, headers: reply.retryAfter ? { "retry-after": String(reply.retryAfter) } : undefined };
    }
    if (path === "/admin/rejection-demo") {
      const auth = await verifyOwnerAuth(header(request, OWNER_AUTH_HEADER) ?? "", app.now());
      if ("error" in auth) return { status: 401, body: auth };
      if (auth.owner.toLowerCase() !== (await app.admin()).toLowerCase()) return { status: 403, body: { error: "admin only" } };
      app.planner.requestRejectionDemo();
      return { status: 202, body: { queued: true } };
    }
  }
  return { status: 404, body: { error: "not found" } };
}

function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown> | undefined> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) return undefined;
    chunks.push(chunk as Buffer);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return body && typeof body === "object" && !Array.isArray(body) ? body : undefined;
  } catch {
    return undefined;
  }
}
