import { NETWORK, type Quote } from "@rollover/core";

export interface GatewayReply {
  readonly status: number;
  readonly body: unknown;
  readonly retryAfter: number | null;
  readonly paymentResponse: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function postGateway(base: string, path: string, init: { headers?: Record<string, string>; body?: unknown }): Promise<GatewayReply> {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...init.headers },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(45_000),
  });
  const text = await response.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  const retry = Number(response.headers.get("retry-after"));
  return {
    status: response.status,
    body,
    retryAfter: Number.isFinite(retry) && retry > 0 ? retry : null,
    paymentResponse: response.headers.get("x-payment-response"),
  };
}

export function postChat(base: string, prompt: string, headers?: Record<string, string>): Promise<GatewayReply> {
  return postGateway(base, "/v1/chat/completions", { headers, body: { messages: [{ role: "user", content: prompt }] } });
}

export function readError(body: unknown): string {
  if (isRecord(body) && typeof body.error === "string") return body.error;
  if (typeof body === "string" && body) return body;
  return "unexpected response";
}

function isHex(value: unknown): value is `0x${string}` {
  return typeof value === "string" && value.startsWith("0x");
}

export function readQuote(body: unknown): Quote | null {
  if (!isRecord(body) || !isRecord(body.quote)) return null;
  const { payTo, asset, epoch, pricePerUnit, expiresAt } = body.quote;
  if (!isHex(payTo) || !isHex(asset) || typeof epoch !== "number" || typeof pricePerUnit !== "number") return null;
  return {
    scheme: "rollover-eip3009",
    network: NETWORK,
    asset,
    payTo,
    epoch,
    units: 1,
    pricePerUnit,
    expiresAt: typeof expiresAt === "number" ? expiresAt : 0,
  };
}

export function readAnswer(body: unknown): string | null {
  if (!isRecord(body) || !Array.isArray(body.choices)) return null;
  const first: unknown = body.choices[0];
  if (!isRecord(first) || !isRecord(first.message)) return null;
  return typeof first.message.content === "string" ? first.message.content : null;
}

export function readNumber(body: unknown, key: string): number | null {
  return isRecord(body) && typeof body[key] === "number" ? body[key] : null;
}
