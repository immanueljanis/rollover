"use client";

import { useState } from "react";
import type { Address } from "viem";
import { Badge } from "@/components/app/ui/Badge";
import { EmptyState } from "@/components/app/ui/EmptyState";
import { Panel } from "@/components/app/ui/Panel";
import { ActionButton } from "@/components/app/wallet/ActionButton";
import { postChat, readAnswer, readError, readNumber, type GatewayReply } from "@/components/app/wallet/chat";
import { isUserRejection, walletErrorMessage } from "@/components/app/wallet/errors";
import { useOwnerAuth } from "@/components/app/wallet/useOwnerAuth";
import { countdown, units } from "@/lib/format";
import { useNow } from "@/lib/hooks";

type ChatState =
  | { readonly phase: "idle" }
  | { readonly phase: "authorizing" }
  | { readonly phase: "asking" }
  | { readonly phase: "answered"; readonly answer: string }
  | { readonly phase: "failed"; readonly title: string; readonly message: string; readonly retryAt?: number };

function failure(reply: GatewayReply): ChatState {
  const reason = readError(reply.body);
  const retryAt = reply.retryAfter ? Date.now() + reply.retryAfter * 1_000 : undefined;
  switch (reply.status) {
    case 401:
      return { phase: "failed", title: "Signature not accepted", message: `${reason}. Send again to sign a fresh timestamp.` };
    case 403:
      return { phase: "failed", title: "Not an owner", message: "This address holds no rCAP. Deposit CAP first; owner requests are free within your allowance." };
    case 429: {
      const allowance = readNumber(reply.body, "allowance");
      return reason === "owner allowance used"
        ? {
            phase: "failed",
            title: "Allowance used for this epoch",
            message: `You used all ${allowance === null ? "" : `${units(allowance)} `}units of your share. It refills at the next reset; meanwhile those units are not sold to buyers.`,
            retryAt,
          }
        : { phase: "failed", title: "No capacity left this epoch", message: `${reason}. This counts as an owner miss; the agent's forecast should prevent it.`, retryAt };
    }
    case 502:
      return { phase: "failed", title: "The model failed", message: "The gateway reached the provider but got no answer. Try again in a moment." };
    default:
      return { phase: "failed", title: `HTTP ${reply.status}`, message: reason };
  }
}

export function OwnerChat({
  gatewayUrl,
  owner,
  hasShares,
  className = "",
}: {
  gatewayUrl: string | null | undefined;
  owner: Address;
  hasShares: boolean;
  className?: string;
}) {
  const auth = useOwnerAuth(owner);
  const [prompt, setPrompt] = useState("");
  const [state, setState] = useState<ChatState>({ phase: "idle" });
  const [sessionUntil, setSessionUntil] = useState<number | null>(null);
  const now = useNow();
  const busy = state.phase === "authorizing" || state.phase === "asking";
  const waitMs = state.phase === "failed" && state.retryAt && now ? state.retryAt - now : 0;
  const sessionLeft = sessionUntil && now ? sessionUntil - now / 1_000 : 0;

  async function send() {
    const text = prompt.trim();
    if (!text || !gatewayUrl || busy) return;
    for (let attempt = 0; attempt < 2; attempt++) {
      setState({ phase: "authorizing" });
      let headers: Record<string, string>;
      try {
        const granted = await auth.authorize();
        headers = granted.headers;
        setSessionUntil(granted.expiresAt);
      } catch (error) {
        return setState({
          phase: "failed",
          title: isUserRejection(error) ? "Signature rejected" : "Could not sign in",
          message: isUserRejection(error) ? "You declined the sign-in message. Nothing was sent." : walletErrorMessage(error),
        });
      }
      setState({ phase: "asking" });
      let reply: GatewayReply;
      try {
        reply = await postChat(gatewayUrl, text, headers);
      } catch (error) {
        return setState({ phase: "failed", title: "Gateway unreachable", message: error instanceof Error ? error.message : String(error) });
      }
      if (reply.status === 200) return setState({ phase: "answered", answer: readAnswer(reply.body) ?? "(the model returned no text)" });
      if (reply.status === 401) {
        auth.invalidate();
        setSessionUntil(null);
        if (attempt === 0) continue;
      }
      return setState(failure(reply));
    }
  }

  return (
    <Panel
      eyebrow="Chat as owner"
      title="Free within your allowance"
      description="Sign one message (no gas) to prove you hold rCAP. The signature is reused for five minutes, then you sign again."
      aside={sessionLeft > 0 ? <Badge tone="live">Signed in · {countdown(sessionLeft)}</Badge> : <Badge>Not signed in</Badge>}
      className={className}
    >
      <form
        className="flex flex-col gap-[14px]"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <label htmlFor="owner-prompt" className="sr-only">
          Prompt
        </label>
        <textarea
          id="owner-prompt"
          rows={3}
          maxLength={1_000}
          value={prompt}
          disabled={busy || !hasShares}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder={hasShares ? "Ask anything. One request uses one unit of your allowance." : "Deposit CAP to get rCAP first."}
          className="wl-field w-full resize-y px-[14px] py-[12px] text-[14px] leading-[22px]"
        />
        <div className="flex flex-wrap items-center gap-x-[18px] gap-y-[10px]">
          <ActionButton
            type="submit"
            size="large"
            label={state.phase === "authorizing" ? (auth.signing ? "Sign in wallet…" : "Checking…") : state.phase === "asking" ? "Asking…" : "Ask as owner"}
            hoverLabel={busy ? "Working…" : "No payment"}
            disabled={busy || !hasShares || !prompt.trim() || !gatewayUrl || waitMs > 0}
          />
          <p className="arche-mono text-[12px] leading-[18px] text-app-muted">
            {waitMs > 0 ? `Allowance refills in ${countdown(waitMs / 1_000)}` : hasShares ? "Usage per owner is not tracked by the gateway yet." : "Owner requests need an rCAP balance."}
          </p>
        </div>
      </form>
      <div className="mt-[20px]">
        {state.phase === "answered" ? (
          <div className="max-h-[360px] overflow-y-auto border border-dashed border-arche-line bg-white px-[18px] py-[16px]">
            <p className="arche-mono text-[14px] leading-[22px] whitespace-pre-wrap text-black">{state.answer}</p>
          </div>
        ) : state.phase === "failed" ? (
          <EmptyState tone="alert" title={state.title}>
            {state.message}
          </EmptyState>
        ) : (
          <EmptyState title={busy ? "Working…" : "The answer appears here"}>No USDC moves on this path: owners already paid for capacity with CAP.</EmptyState>
        )}
      </div>
    </Panel>
  );
}
