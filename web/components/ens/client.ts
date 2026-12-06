import { createPublicClient, http } from "viem";
import { sepolia } from "viem/chains";

export const EXPLORER = "https://sepolia.etherscan.io";

export const sepoliaClient = createPublicClient({
  chain: sepolia,
  transport: http(process.env.NEXT_PUBLIC_RPC_URL || undefined),
  batch: { multicall: true },
});
