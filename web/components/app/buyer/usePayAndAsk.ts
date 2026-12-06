"use client";

import { PAYMENT_HEADER, RECEIVE_WITH_AUTHORIZATION_TYPES, usdcDomain, type Authorization, type Quote } from "@rollover/core";
import { useState } from "react";
import { bytesToHex, type Address, type Hex } from "viem";
import { usePublicClient, useSignTypedData } from "wagmi";
import { getConnection } from "wagmi/actions";
import { postChat, readAnswer, readError, readQuote, type GatewayReply } from "@/components/app/wallet/chat";
import { SEPOLIA_ID, wagmiConfig } from "@/components/app/wallet/config";
import { isUserRejection, walletErrorMessage } from "@/components/app/wallet/errors";

const VALID_FOR_S = 3_600;

export type FlowStep = "quote" | "sign" | "pay" | "answer" | "settle";

export type FailureKind = "sold-out" | "provider" | "rejected" | "wrong-network" | "payment" | "balance" | "network" | "unknown";

export interface Failure {
  readonly kind: FailureKind;
  readonly message: string;
}

export type Run =
  | { readonly phase: "idle" }
  | { readonly phase: "quoting" }
  | { readonly phase: "signing"; readonly quote: Quote; readonly requoted: boolean }
  | { readonly phase: "paying"; readonly quote: Quote; readonly nonce: Hex; readonly requoted: boolean }
  | {
      readonly phase: "answered";
      readonly quote: Quote;
      readonly nonce: Hex;
      readonly answer: string;
      readonly fromBlock: bigint | null;
      readonly answeredAt: number;
      readonly requoted: boolean;
    }
  | { readonly phase: "failed"; readonly step: FlowStep; readonly failure: Failure; readonly quote?: Quote };

function randomNonce(): Hex {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}

function encodePaymentHeader(epoch: number, authorization: Authorization, signature: Hex): string {
  return btoa(JSON.stringify({ epoch, authorization, signature }));
}

function failureFromReply(reply: GatewayReply): Failure {
  const reason = readError(reply.body);
  if (reply.status === 409) return { kind: "sold-out", message: reason };
  if (reply.status === 502) return { kind: "provider", message: reason };
  if (reply.status === 402) return { kind: reason === "payer balance too low" ? "balance" : "payment", message: reason };
  return { kind: "unknown", message: `HTTP ${reply.status}: ${reason}` };
}

export function usePayAndAsk(gatewayUrl: string | null | undefined, buyer: Address | undefined) {
  const [run, setRun] = useState<Run>({ phase: "idle" });
  const signTypedData = useSignTypedData();
  const publicClient = usePublicClient({ chainId: SEPOLIA_ID });

  async function ask(base: string, prompt: string, headers?: Record<string, string>): Promise<GatewayReply | Failure> {
    try {
      return await postChat(base, prompt, headers);
    } catch (error) {
      return { kind: "network", message: `Gateway unreachable: ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  async function payAndAsk(prompt: string) {
    if (!gatewayUrl || !buyer) return;
    setRun({ phase: "quoting" });
    const first = await ask(gatewayUrl, prompt);
    if ("kind" in first) return setRun({ phase: "failed", step: "quote", failure: first });
    if (first.status !== 402) return setRun({ phase: "failed", step: first.status === 502 ? "answer" : "quote", failure: failureFromReply(first) });
    let quote = readQuote(first.body);
    if (!quote) return setRun({ phase: "failed", step: "quote", failure: { kind: "unknown", message: "402 without a quote" } });

    for (let requoted = false; ; requoted = true) {
      if (getConnection(wagmiConfig).chainId !== SEPOLIA_ID) {
        return setRun({ phase: "failed", step: "sign", quote, failure: { kind: "wrong-network", message: "Wallet left Sepolia" } });
      }
      setRun({ phase: "signing", quote, requoted });
      const authorization: Authorization = {
        from: buyer,
        to: quote.payTo,
        value: String(quote.pricePerUnit),
        validAfter: "0",
        validBefore: String(Math.floor(Date.now() / 1000) + VALID_FOR_S),
        nonce: randomNonce(),
      };
      let signature: Hex;
      try {
        signature = await signTypedData.mutateAsync({
          account: buyer,
          domain: usdcDomain(quote.asset),
          types: RECEIVE_WITH_AUTHORIZATION_TYPES,
          primaryType: "ReceiveWithAuthorization",
          message: {
            from: authorization.from,
            to: authorization.to,
            value: BigInt(authorization.value),
            validAfter: BigInt(authorization.validAfter),
            validBefore: BigInt(authorization.validBefore),
            nonce: authorization.nonce,
          },
        });
      } catch (error) {
        const kind: FailureKind = isUserRejection(error)
          ? "rejected"
          : getConnection(wagmiConfig).chainId !== SEPOLIA_ID
            ? "wrong-network"
            : "unknown";
        return setRun({ phase: "failed", step: "sign", quote, failure: { kind, message: walletErrorMessage(error) } });
      }

      setRun({ phase: "paying", quote, nonce: authorization.nonce, requoted });
      const paid = await ask(gatewayUrl, prompt, { [PAYMENT_HEADER]: encodePaymentHeader(quote.epoch, authorization, signature) });
      if ("kind" in paid) return setRun({ phase: "failed", step: "pay", quote, failure: paid });

      if (paid.status === 200) {
        const fromBlock = await publicClient?.getBlockNumber().catch(() => undefined);
        return setRun({
          phase: "answered",
          quote,
          nonce: authorization.nonce,
          answer: readAnswer(paid.body) ?? "(the model returned no text)",
          fromBlock: fromBlock ? fromBlock - 5n : null,
          answeredAt: Date.now(),
          requoted,
        });
      }
      const fresh = paid.status === 402 ? readQuote(paid.body) : null;
      if (!requoted && fresh && fresh.epoch !== quote.epoch) {
        quote = fresh;
        continue;
      }
      return setRun({ phase: "failed", step: paid.status === 502 ? "answer" : "pay", quote, failure: failureFromReply(paid) });
    }
  }

  const busy = run.phase === "quoting" || run.phase === "signing" || run.phase === "paying";
  return { run, busy, payAndAsk, reset: () => setRun({ phase: "idle" }) };
}
