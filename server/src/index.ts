import { createServer } from "node:http";
import { loadConfig } from "./config.ts";

/**
 * Composition root: the only place that wires config, chain clients and modules together.
 * For now it serves `GET /health` so the host can see the process is up; the provider, gateway and planner
 * attach their routes here in later tasks.
 */
function main(): void {
  const config = loadConfig();
  const vault = config.vault.kind === "ens" ? config.vault.name : config.vault.address;
  const health = JSON.stringify({ ok: true, vault });

  createServer((request, response) => {
    if (request.method === "GET" && request.url === "/health") {
      response.writeHead(200, { "content-type": "application/json" }).end(health);
      return;
    }
    response.writeHead(404).end();
  }).listen(config.port, () => {
    console.log(`rollover server listening: vault=${vault} model=${config.upstream.model} port=${config.port}`);
  });
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
