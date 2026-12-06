"use client";

import Link from "next/link";
import { useState } from "react";
import type { Address } from "viem";
import { Badge } from "@/components/app/ui/Badge";
import { Panel } from "@/components/app/ui/Panel";
import { ActionButton } from "@/components/app/wallet/ActionButton";
import { postGateway, readError } from "@/components/app/wallet/chat";
import { walletErrorMessage } from "@/components/app/wallet/errors";
import { useOwnerAuth } from "@/components/app/wallet/useOwnerAuth";
import { clockTime } from "@/lib/format";

type DemoState =
  | { readonly phase: "idle" }
  | { readonly phase: "working" }
  | { readonly phase: "queued"; readonly at: number }
  | { readonly phase: "failed"; readonly message: string };

export function RejectionDemo({ admin, gatewayUrl, className = "" }: { admin: Address; gatewayUrl: string | null | undefined; className?: string }) {
  const auth = useOwnerAuth(admin);
  const [state, setState] = useState<DemoState>({ phase: "idle" });

  async function trigger() {
    if (!gatewayUrl) return;
    setState({ phase: "working" });
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const { headers } = await auth.authorize();
        const reply = await postGateway(gatewayUrl, "/admin/rejection-demo", { headers });
        if (reply.status === 202) return setState({ phase: "queued", at: Math.floor(Date.now() / 1000) });
        if (reply.status === 401 && attempt === 0) {
          auth.invalidate();
          continue;
        }
        return setState({ phase: "failed", message: `HTTP ${reply.status}: ${readError(reply.body)}` });
      } catch (error) {
        return setState({ phase: "failed", message: walletErrorMessage(error) });
      }
    }
  }

  return (
    <Panel
      eyebrow="Rejection demo"
      title="Make the agent break the rules"
      description="The gateway sends two agent transactions the vault must refuse: one sells the owners' reserve (OverReserve), one prices under the floor (BelowFloor). Both are mined as reverts so they show on Etherscan."
      aside={state.phase === "queued" ? <Badge tone="live">Queued {clockTime(state.at)}</Badge> : undefined}
      className={className}
    >
      <div className="flex flex-col items-start gap-[14px]">
        <ActionButton
          size="large"
          tone="accent"
          label={state.phase === "working" ? (auth.signing ? "Sign in wallet…" : "Sending…") : "Run rejection demo"}
          hoverLabel={state.phase === "working" ? "Working…" : "2 mined reverts"}
          disabled={state.phase === "working" || !gatewayUrl}
          onClick={() => void trigger()}
        />
        {state.phase === "queued" && (
          <p role="status" className="arche-mono text-[13px] leading-[20px] text-black">
            Queued. The two reverts appear in about 30 to 60 s under Rejected actions on the{" "}
            <Link href="/dashboard" className="app-link">
              dashboard
            </Link>
            .
          </p>
        )}
        {state.phase === "failed" && (
          <p role="alert" className="arche-mono text-[13px] leading-[20px] text-app-alert">
            {state.message}
          </p>
        )}
      </div>
    </Panel>
  );
}
