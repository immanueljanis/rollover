import { createServer } from "node:http";
import { Chain } from "./chain.ts";
import { loadConfig } from "./config.ts";
import { Gateway } from "./gateway/gateway.ts";
import { Settler } from "./gateway/settler.ts";
import { Planner } from "./planner/planner.ts";
import { Provider } from "./provider/provider.ts";
import { openAiUpstream } from "./provider/upstream.ts";
import { createHandler } from "./routes.ts";

/** How often queued sales are settled through the vault (task 7.5). */
const SETTLE_EVERY_MS = 15_000;

/**
 * Composition root: the only place that wires config, the chain adapter, the provider, the gateway and the
 * planner together. Only one server may run with a given agent key, or two planners race for the same nonces.
 */
async function main(): Promise<void> {
  const config = loadConfig();
  const chain = await Chain.connect(config);
  const listPrice = Number(config.listPricePerUnit);
  const provider = new Provider(chain, openAiUpstream(config.upstream), listPrice);
  const settler = new Settler(chain);
  const gateway = new Gateway(chain, (holder, request) => provider.complete(holder, request), settler, listPrice);
  const planner = new Planner(chain, gateway, listPrice);

  const handler = createHandler({
    vault: chain.vault,
    usdc: chain.usdc,
    agent: chain.agent,
    provider,
    gateway,
    settler,
    planner,
    admin: () => chain.admin(),
    now: () => chain.now(),
  });
  createServer(handler).listen(config.port, () => {
    console.log(`rollover server listening: vault=${chain.vault} agent=${chain.agent} model=${config.upstream.model} port=${config.port}`);
  });
  setInterval(() => void settler.flush().catch((error: Error) => console.error(`settle failed: ${error.message}`)), SETTLE_EVERY_MS);
  planner.start();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
