/** Output length of one capacity unit: one completion with at most this many tokens (design D6). */
export const MAX_TOKENS_PER_UNIT = 256;

/** What a completion call returned: the upstream status and its JSON body. */
export interface UpstreamReply {
  readonly status: number;
  readonly body: unknown;
}

/** Sends one chat completion. Tests pass a fake; the server passes `openAiUpstream`. */
export type Upstream = (request: Record<string, unknown>) => Promise<UpstreamReply>;

/**
 * An OpenAI-compatible upstream. The model is forced to the configured one and `max_tokens` is capped, so one
 * request is always one bounded unit whatever the client asks for. Streaming is turned off.
 */
export function openAiUpstream(settings: { baseUrl: string; apiKey: string; model: string }): Upstream {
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
      const response = await fetch(`${settings.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${settings.apiKey}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
      return { status: response.status, body: await response.json().catch(() => ({})) };
    } catch (error) {
      return { status: 502, body: { error: { message: `upstream unreachable: ${(error as Error).message}` } } };
    }
  };
}
