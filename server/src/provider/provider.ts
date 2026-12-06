import { epochAt, secondsUntilReset } from "@rollover/core";
import type { Address } from "viem";
import type { VaultReader } from "../chain.ts";
import { QuotaLedger } from "./ledger.ts";
import type { Upstream, UpstreamReply } from "./upstream.ts";

/** A provider answer: the HTTP status, the body, and for 429 the seconds until the next reset. */
export interface ProviderReply extends UpstreamReply {
  readonly retryAfter?: number;
}

/**
 * The mock capacity provider (capacity-gateway). A holder's quota for an epoch is its CAP balance at the first
 * request of the epoch times the units per token, and unused units expire at the reset.
 */
export class Provider {
  readonly ledger = new QuotaLedger();
  private readonly chain: Pick<VaultReader, "clock" | "now" | "capUnits">;
  private readonly upstream: Upstream;
  readonly listPricePerUnit: number;

  constructor(chain: Pick<VaultReader, "clock" | "now" | "capUnits">, upstream: Upstream, listPricePerUnit: number) {
    this.chain = chain;
    this.upstream = upstream;
    this.listPricePerUnit = listPricePerUnit;
  }

  /** Serves one completion for `holder`, or answers 429 with the seconds until the reset when no unit is left. */
  async complete(holder: Address, request: Record<string, unknown>): Promise<ProviderReply> {
    const now = this.chain.now();
    const epoch = epochAt(this.chain.clock, now);
    const key = holder.toLowerCase();
    if (!this.ledger.isOpen(epoch, key)) this.ledger.open(epoch, key, await this.chain.capUnits(holder));
    if (!this.ledger.take(epoch, key)) {
      const retryAfter = secondsUntilReset(this.chain.clock, now);
      return { status: 429, retryAfter, body: { error: { message: `quota exhausted, resets in ${retryAfter}s` } } };
    }
    const reply = await this.upstream(request);
    if (reply.status === 200) return reply;
    this.ledger.refund(epoch, key);
    return reply.status === 429 ? { status: 503, body: { error: { message: "upstream rate limited" } } } : reply;
  }

  /** The provider's own price per unit and its epoch length (task 6.3). */
  pricing(asset: Address): { listPricePerUnit: number; epochLength: number; asset: Address } {
    return { listPricePerUnit: this.listPricePerUnit, epochLength: this.chain.clock.length, asset };
  }
}
