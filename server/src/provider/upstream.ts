/** Output length of one capacity unit: one completion with at most this many tokens (design D6). */
export const MAX_TOKENS_PER_UNIT = 256;

/** What a completion call returned: the upstream status and its JSON body. */
export interface UpstreamReply {
  readonly status: number;
  readonly body: unknown;
}

/** Sends one chat completion. Tests pass a fake; the server passes `openAiUpstream`. */
export type Upstream = (request: Record<string, unknown>) => Promise<UpstreamReply>;

/** Extra attempts after an upstream rate limit (HTTP 429) before the 429 is passed on. */
export const RATE_LIMIT_RETRIES = 3;
/** Longest wait between attempts, whatever the upstream's `retry-after` asks for. */
export const MAX_RETRY_WAIT_MS = 5_000;
const DEFAULT_RETRY_WAIT_MS = 1_000;

/** The wait before the next attempt: the upstream's `retry-after` in seconds, capped, or one second without it. */
export function retryWait(retryAfter: string | null): number {
  const seconds = Number.parseFloat(retryAfter ?? "");
  if (!Number.isFinite(seconds) || seconds < 0) return DEFAULT_RETRY_WAIT_MS;
  return Math.min(MAX_RETRY_WAIT_MS, Math.ceil(seconds * 1_000));
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * An OpenAI-compatible upstream. The model is forced to the configured one and `max_tokens` is capped, so one
 * request is always one bounded unit whatever the client asks for. Streaming is turned off. A free-tier upstream
 * limits requests per minute, and owners send their epoch's requests in bursts, so a 429 is retried after the
 * upstream's `retry-after` instead of failing an owner request that is inside its allowance.
 */
export function openAiUpstream(
  settings: { baseUrl: string; apiKey: string; model: string },
  wait: (ms: number) => Promise<void> = sleep,
): Upstream {
  return async (request) => {
    const asked = Number(request.max_tokens ?? request.max_completion_tokens ?? MAX_TOKENS_PER_UNIT);
    const body = {
      ...request,
      model: settings.model,
      stream: false,
      max_tokens: Math.min(MAX_TOKENS_PER_UNIT, asked > 0 ? asked : MAX_TOKENS_PER_UNIT),
    };
    delete (body as Record<string, unknown>).max_completion_tokens;
    try {
      for (let attempt = 0; ; attempt++) {
        const response = await fetch(`${settings.baseUrl.replace(/\/$/, "")}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${settings.apiKey}` },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(30_000),
        });
        if (response.status !== 429 || attempt === RATE_LIMIT_RETRIES) {
          return { status: response.status, body: await response.json().catch(() => ({})) };
        }
        await response.body?.cancel();
        await wait(retryWait(response.headers.get("retry-after")));
      }
    } catch (error) {
      return { status: 502, body: { error: { message: `upstream unreachable: ${(error as Error).message}` } } };
    }
  };
}
