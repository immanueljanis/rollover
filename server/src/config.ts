export type Hex = `0x${string}`;

export type Env = Readonly<Record<string, string | undefined>>;

/**
 * How the server finds its vault: an ENS name resolved at startup, or a raw address.
 * The ENS form is preferred so the same env works after a redeploy.
 */
export type VaultRef =
  | { readonly kind: "ens"; readonly name: string }
  | { readonly kind: "address"; readonly address: Hex };

/**
 * Server settings. Only values the chain cannot provide live here (design D13).
 * USDC, CAP, the pool manager, epoch length and units per token are read from the vault at startup.
 * `listPricePerUnit` is in USDC base units (6 decimals), so 10000 is 0.01 USDC.
 */
export interface Config {
  readonly rpcUrl: string;
  readonly agentPrivateKey: Hex;
  readonly vault: VaultRef;
  readonly upstream: {
    readonly baseUrl: string;
    readonly apiKey: string;
    readonly model: string;
  };
  readonly listPricePerUnit: bigint;
  readonly port: number;
}

/**
 * Thrown when the environment is incomplete or malformed; lists every problem at once.
 */
export class ConfigError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid server env:\n- ${issues.join("\n- ")}`);
    this.name = "ConfigError";
    this.issues = issues;
  }
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const PRIVATE_KEY = /^0x[0-9a-fA-F]{64}$/;

/**
 * Reads variables and collects problems instead of stopping at the first one,
 * so one run of the server shows everything that needs fixing.
 */
class EnvReader {
  readonly issues: string[] = [];
  private readonly env: Env;

  constructor(env: Env) {
    this.env = env;
  }

  text(name: string, fallback?: string): string {
    const value = this.env[name]?.trim() || fallback;
    if (value === undefined) this.issues.push(`${name} is required`);
    return value ?? "";
  }

  privateKey(name: string): Hex {
    const value = this.text(name);
    if (value && !PRIVATE_KEY.test(value)) this.issues.push(`${name} must be a 0x-prefixed 32-byte hex key`);
    return value as Hex;
  }

  vault(name: string): VaultRef {
    const value = this.text(name);
    if (ADDRESS.test(value)) return { kind: "address", address: value as Hex };
    if (value && !value.includes(".")) this.issues.push(`${name} must be an ENS name or a 0x address`);
    return { kind: "ens", name: value };
  }

  positiveInt(name: string, fallback: number): number {
    const value = Number(this.text(name, String(fallback)));
    if (!Number.isSafeInteger(value) || value <= 0) this.issues.push(`${name} must be a positive integer`);
    return value;
  }

  positiveBigInt(name: string, fallback: bigint): bigint {
    const value = this.text(name, String(fallback));
    if (!/^[1-9][0-9]*$/.test(value)) {
      this.issues.push(`${name} must be a positive integer`);
      return 0n;
    }
    return BigInt(value);
  }
}

/**
 * Builds the config from `env`. Pass a plain object in tests.
 * Throws `ConfigError` listing every missing or malformed variable.
 */
export function loadConfig(env: Env = process.env): Config {
  const read = new EnvReader(env);
  const config: Config = {
    rpcUrl: read.text("RPC_URL"),
    agentPrivateKey: read.privateKey("AGENT_PRIVATE_KEY"),
    vault: read.vault("VAULT"),
    upstream: {
      baseUrl: read.text("UPSTREAM_BASE_URL"),
      apiKey: read.text("UPSTREAM_API_KEY", ""),
      model: read.text("UPSTREAM_MODEL"),
    },
    listPricePerUnit: read.positiveBigInt("LIST_PRICE_PER_UNIT", 10_000n),
    port: read.positiveInt("PORT", 8787),
  };
  if (read.issues.length > 0) throw new ConfigError(read.issues);
  return config;
}
