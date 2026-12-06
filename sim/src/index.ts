import { buyerAccount, flag, loadContext, ownerAccount } from "./context.ts";
import { runBuyer } from "./buyer.ts";
import { depositAll, runOwners } from "./owner.ts";

/** Buyer limits in USDC base units: at most 0.009 per unit and 0.20 per run, as in the buyer-agent spec. */
const BUYER_LIMITS = { maxPrice: 9_000, budget: 200_000 };

const USAGE = `usage: pnpm --filter @rollover/sim sim <command> [--owners N] [--buyers N] [--epochs N]
  setup    deposit every owner's CAP into the vault
  owners   run the owner usage simulators
  buyers   run the buyer agents (20 documents each)
  run      owners and buyers together`;

/** CLI entry: actors come from SIM_MNEMONIC, and their counts are flags, never config (design D13). */
async function main(): Promise<void> {
  const command = process.argv[2];
  if (!command || !["setup", "owners", "buyers", "run"].includes(command)) {
    console.log(USAGE);
    process.exit(command ? 1 : 0);
  }
  const ctx = await loadContext();
  console.log(`vault ${ctx.vaultName ?? ""} ${ctx.vault} via ${ctx.gatewayUrl}`);
  const owners = Array.from({ length: flag("owners", 2) }, (_, i) => ownerAccount(ctx.mnemonic, i));
  const buyers = Array.from({ length: flag("buyers", 2) }, (_, i) => buyerAccount(ctx.mnemonic, i));
  const epochs = flag("epochs", 10);

  if (command === "setup") return depositAll(ctx, owners);
  const work: Promise<unknown>[] = [];
  if (command === "owners" || command === "run") work.push(runOwners(ctx, owners, epochs));
  if (command === "buyers" || command === "run") {
    work.push(...buyers.map((buyer, i) => runBuyer(ctx, buyer, `buyer${i}`, BUYER_LIMITS)));
  }
  await Promise.all(work);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
