import { parseSignature, type Address, type Hash, type Hex } from "viem";
import type { Payment } from "@rollover/core";
import type { Mined, SaleArgs } from "../chain.ts";

/** The chain calls the settler needs: the vault's epoch and the agent's `settleSales`. */
export interface SettleChain {
  chainEpoch(): Promise<number>;
  write(functionName: "settleSales", args: readonly unknown[]): Promise<Mined>;
}

/** Most sales in one `settleSales` call, which keeps a batch well under the block gas limit. */
const MAX_BATCH = 20;

/** Turns a served buyer payment into the vault's sale struct for one unit. */
export function toSale(payment: Payment): SaleArgs {
  const auth = payment.authorization;
  const signature = parseSignature(payment.signature as Hex);
  return {
    epoch: BigInt(payment.epoch),
    buyer: auth.from as Address,
    units: 1n,
    amount: BigInt(auth.value),
    validAfter: BigInt(auth.validAfter),
    validBefore: BigInt(auth.validBefore),
    nonce: auth.nonce as Hash,
    v: Number(signature.v ?? BigInt(signature.yParity + 27)),
    r: signature.r,
    s: signature.s,
  };
}

/**
 * Queues served sales and settles them through the vault in batches (design D3). A sale waits until the vault's
 * epoch has reached the sale's epoch. A batch is all-or-nothing in the vault, so when a batch fails its simulation
 * each sale is retried alone and only the failing ones are dropped.
 */
export class Settler {
  private pending: SaleArgs[] = [];
  readonly settled: { hash: Hash; sales: number; at: number }[] = [];
  readonly dropped: { nonce: Hash; reason: string }[] = [];
  private readonly chain: SettleChain;
  private flushing = false;

  constructor(chain: SettleChain) {
    this.chain = chain;
  }

  add(sale: SaleArgs): void {
    this.pending.push(sale);
  }

  hasNonce(nonce: string): boolean {
    return this.pending.some((sale) => sale.nonce.toLowerCase() === nonce.toLowerCase());
  }

  /** USDC that `buyer` has authorized in sales not yet settled. */
  pendingFor(buyer: string): bigint {
    return this.pending
      .filter((sale) => sale.buyer.toLowerCase() === buyer.toLowerCase())
      .reduce((sum, sale) => sum + sale.amount, 0n);
  }

  get queued(): number {
    return this.pending.length;
  }

  async flush(): Promise<void> {
    if (this.flushing || this.pending.length === 0) return;
    this.flushing = true;
    try {
      const epoch = await this.chain.chainEpoch();
      const late = this.pending.filter((sale) => Number(sale.epoch) + 1 < epoch);
      for (const sale of late) this.dropped.push({ nonce: sale.nonce, reason: "epoch closed before settlement" });
      const ready = this.pending.filter((sale) => Number(sale.epoch) <= epoch && !late.includes(sale)).slice(0, MAX_BATCH);
      this.pending = this.pending.filter((sale) => !late.includes(sale) && !ready.includes(sale));
      if (ready.length === 0) return;
      try {
        await this.settle(ready);
      } catch {
        for (const sale of ready) {
          try {
            await this.settle([sale]);
          } catch (error) {
            this.dropped.push({ nonce: sale.nonce, reason: (error as Error).message.split("\n")[0] });
          }
        }
      }
    } finally {
      this.flushing = false;
    }
  }

  private async settle(sales: SaleArgs[]): Promise<void> {
    const mined = await this.chain.write("settleSales", [sales]);
    if (mined.reverted) throw new Error(`settleSales reverted: ${mined.hash}`);
    this.settled.push({ hash: mined.hash, sales: sales.length, at: Math.floor(Date.now() / 1000) });
    console.log(`settled ${sales.length} sale(s) in ${mined.hash}`);
  }
}
