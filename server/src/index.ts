import { loadConfig } from "./config.ts";

/**
 * Composition root: the only place that wires config, chain clients and modules together.
 * For now it only proves the environment is complete; the provider, gateway and planner attach here in later tasks.
 */
function main(): void {
  const config = loadConfig();
  const vault = config.vault.kind === "ens" ? config.vault.name : config.vault.address;
  console.log(`rollover server config ok: vault=${vault} model=${config.upstream.model} port=${config.port}`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
