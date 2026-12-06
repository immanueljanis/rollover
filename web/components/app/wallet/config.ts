import { createConfig, http, injected } from "wagmi";
import { sepolia } from "wagmi/chains";

export const wagmiConfig = createConfig({
  chains: [sepolia],
  connectors: [injected()],
  transports: { [sepolia.id]: http(process.env.NEXT_PUBLIC_RPC_URL || undefined, { batch: true }) },
  batch: { multicall: true },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}

export const SEPOLIA_ID = sepolia.id;
export const VAULT_INPUT = process.env.NEXT_PUBLIC_VAULT ?? "";
export const CIRCLE_FAUCET = "https://faucet.circle.com";
