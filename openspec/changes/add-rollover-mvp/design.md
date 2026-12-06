# Design

## Context

See `proposal.md` (Why) for the motivation and `specs/` for the behavior contract. This design covers the hackathon build for ETHGlobal Agentic Markets (Classic track). The constraints that shape it:

- **Time:** about 10 hours of build time for a team of three: smart contracts, agent/backend and frontend.
- **Prize targets:** Uniswap and ENS, both on Ethereum Sepolia. Their rules:
  - Uniswap requires `FEEDBACK.md` and the feedback form.
  - ENS requires names on Sepolia, a live demo and no hard-coded values.
- **Real capacity tokens are out of reach.**
  - Venice DIEM lives on Base mainnet.
  - Venice's docs warn against sending DIEM to a contract.
  - We have not checked Venice's terms on resale.
  - The build therefore uses a mock capacity token, `CAP`, with the same meaning as DIEM: holding it grants daily-reset inference.
- **Many signers:** every on-chain action must be visible on a Sepolia block explorer, including rejected agent actions.

## Goals / Non-Goals

**Goals:**
- Prove the full loop on Sepolia: deposit, owner use, sell window, paid sales, compounding and a rising `rCAP` rate.
- Make the two agent rejections (`OverReserve`, `BelowFloor`) happen on-chain and appear on the explorer.
- Keep every buyer payment flowing to the vault, never to an agent wallet.

**Non-Goals:**
- Integration with real providers (DIEM, GPU hosts), and any custody of real-provider API keys.
- A secondary market for `rCAP`. The `rCAP`/`CAP` pool is a stretch task.
- Privacy of prompts that pass through the gateway (TEE is future work).
- Production-grade oracle pricing for compounding.

## Decisions

### D1. Ethereum Sepolia as the only chain
ENS, the Uniswap v4 PoolManager (`0xE03A1074c86CFeDd5C142C4F04F1a1536e203543`, which has code on Sepolia) and Circle USDC with EIP-3009 are all on Sepolia. One chain keeps one RPC, one explorer and one set of addresses.
- *Alternative rejected: Tachi.* Contracts cannot hold the native asset, there is no DEX or ENS, and the 1M gas cap applies.
- *Alternative rejected: Base Sepolia.* ENS names live on Sepolia L1, so records would point across chains and add work.

### D2. ERC-4626 vault with `CAP` as the asset
The vault is an ERC-4626 vault, and its share is `rCAP`. Revenue is compounded into `CAP`, so `convertToAssets` rises. That is the liquid staking behavior.
- We use OpenZeppelin's ERC-4626 with a decimals offset, which defends against the first-depositor inflation attack.
- *Alternative rejected: a reward-per-share accumulator that pays USDC.* It has no rising exchange rate, so the share is less useful as a liquid token.

### D3. Sales settle through the vault with `receiveWithAuthorization`
The buyer signs an EIP-3009 authorization to the vault. The gateway batches these and calls `settleSales` on the vault, which then calls USDC `receiveWithAuthorization`.
- That function requires the caller to be the payee. A third party therefore cannot submit the authorization directly and skip the sold-count check.
- The 402 quote follows the x402 shape: price, asset, network, `payTo` = vault, expiry. Settlement is our own, because it must pass through the vault.
- *Alternative rejected: a standard x402 facilitator paying the vault.* Sales would not be counted on-chain, so `WindowSoldOut` could not be enforced.

### D4. Epochs from block time, 60 seconds in the demo
- `epoch = (block.timestamp - genesis) / epochLength`.
- The demo uses `epochLength = 60` so that several resets fit in one video. It is configurable.
- The agent opens the window for epoch N+1 during epoch N, because Sepolia blocks arrive about every 12 s.
- A sale names its epoch. The vault accepts settlement for the current epoch or the one that just ended, so late batches still count against the right window.

### D5. One TypeScript service for provider, gateway and planner
One service (`server/`) contains three modules:
- the mock provider (D6)
- the sales gateway
- the planning loop

Each module keeps its own boundary. One process means one deploy and no network contracts between modules.
- *Alternative rejected: three services.* It adds deploy and wiring time without changing behavior.

### D6. Mock provider over an OpenAI-compatible upstream
- At each epoch start, the provider reads holder `CAP` balances with viem and computes quotas.
- It forwards requests to an OpenAI-compatible upstream. The upstream is set by env: a small open model, hosted or local. The demo uses Groq (`qwen/qwen3.8-27b`) because its free tier needs no spend; the choice changes cost only, not behavior. Groq retired `llama-3.1-8b-instant` for new keys, and Qwen used the fewest tokens per summary (about 100) of the models measured, which matters under the 8,000 tokens-per-minute free limit.
- One unit is one completion with `max_tokens` capped.
- Quotas live in memory and reset each epoch. Expired units are written to the epoch metrics.

### D7. Planning rules are deterministic; the LLM sits in the buyer agents
- **Forecast:** empirical P90 of each owner's last 12 epochs. An owner with no history is forecast at their full allowance.
- **Reserve:** `max(sum(forecasts), minReserve)`, capped at capacity.
- **Price:** `p(t) = max(floor, p0 * (1 - t/T)^alpha)`, where `p0 = listPrice * (1 - startDiscount)` and the default `alpha = 0.5`. This keeps the price high for most of the epoch and drops it near the reset.

Deterministic rules are testable and easy to explain. The LLM does real work in the buyer agents' tasks. An LLM parser for owner booking requests ("reserve 50 units at 09:00") is a stretch task.
- *Alternative rejected: an LLM forecast.* It cannot be tested within the time we have, and it adds no proven accuracy.

### D8. Compounding through a direct v4 `unlock` callback
The vault calls `PoolManager.unlock`. In the callback it swaps USDC to `CAP`, settles USDC and takes `CAP`. The pool is `CAP`/USDC with no hook and a 0.30% fee, seeded by the team.
- **Slippage:** the vault reads `slot0` before the swap and enforces both `maxSlippageBps` and the caller's `minOut`.
- *Alternative rejected: the Universal Router.* It needs Permit2 and extra approvals. A direct `unlock` also shows real v4 integration.

### D9. Roles
- **Admin** (team deployer): sets the policy, the fee (capped at 10%) and the agent address.
- **Agent** (planning loop key): may call `openWindow`, `settleSales` and `compound` only.
- **Owners:** depositors.

No role can move vault assets except through redemption by share holders and the swap in `compound`.

### D10. Rejected actions are mined on purpose
Wallet libraries estimate gas first. A reverting call is then refused locally and never reaches the chain. For the two scripted rejections in the demo, the agent sends with an explicit gas limit, so the transaction is mined, reverts, and shows on the explorer.
- Reverted transactions emit no events. The gateway therefore keeps the hashes of reverted agent transactions and serves them to the dashboard.

### D11. ENS layout
- **Parent name:** registered on Sepolia during setup; choose an available name.
- **Vault subname:**
  - address record = vault
  - text records: `url`, `rollover.lstoken`, `rollover.source`, `rollover.epoch`, `rollover.floor`
- **Agent subnames:** one per agent, each with a primary name set, so `SaleSettled` buyers show by name.
- **Stretch:** grant the agent key permission to edit only the vault's `rollover.floor` and `url` records, using ENS access control.

### D12. Dashboard data sources
The dashboard (`web/`, Next.js) reads two sources:
- `WindowOpened`, `SaleSettled` and `Compounded` events and the `rCAP` exchange rate, from Sepolia through viem
- per-epoch metrics, the current quote and the reverted transaction list, from the gateway

### D13. Configuration lives with each deployable; the chain is the source of truth
Each deployable unit owns its config and its `.env.example`. No root `.env` is shared.

| Unit | Env holds | Reads from chain |
|---|---|---|
| `contracts/` | `RPC_URL`, `ETHERSCAN_API_KEY`, and deploy parameters (agent address, epoch length, units per token, minimum reserve, floor, fee). `DEPLOYER_PRIVATE_KEY` for a throwaway Sepolia deployer, kept in the gitignored `.env`; a Foundry keystore account (`--account`) also works. | Nothing |
| `server/` | `RPC_URL`, `AGENT_PRIVATE_KEY`, `VAULT` (ENS name or address), upstream model settings, list price, `PORT` | USDC, `CAP`, PoolManager, epoch length and units per token, all from the vault |
| `sim/` | `RPC_URL`, `VAULT`, `SIM_MNEMONIC` | Everything else, through ENS and the vault |
| `web/` | `NEXT_PUBLIC_RPC_URL`, `NEXT_PUBLIC_VAULT` | Gateway URL from the ENS `url` record; the rest from the vault |

Why this split:
- Deploy parameters are written once, into the vault, and every other unit reads them back. A value therefore cannot drift between services.
- Owners and buyers are simulation actors, not configuration. `sim` derives as many accounts as it needs from one mnemonic, and the counts are CLI flags (`--owners 3 --buyers 2`). Owner i uses `m/44'/60'/0'/0/i` and buyer i uses `m/44'/60'/1'/0/i`, so changing one count never moves the other group's addresses.
- *Alternative rejected:* one key variable per actor (`OWNER_A_PRIVATE_KEY`, ...). It fixes the actor count in config and spreads keys across one shared file.

### D14. Package layout: a pure domain core and adapters at the edges

```
contracts/          Solidity: CAP, vault (Foundry)
packages/core/      pure TypeScript domain rules, no I/O:
                    epoch math, buyer admission, price curve,
                    demand forecast, reserve proposal, vault ABI
server/src/
  config.ts         env parsing (D13)
  chain/            viem clients; vault reads and writes
  provider/         mock capacity provider (capacity-gateway)
  gateway/          owner and paid routes, settlement queue (capacity-sales)
  planner/          planning loop (sell-planning, revenue-compounding)
  index.ts          composition root: wires config, chain and modules
sim/                owner usage simulators and buyer agents (buyer-agent)
web/                dashboard (vault-dashboard)
```

Why this layout:
- The rules that decide money and priority are pure functions in `packages/core`. Unit tests cover them without a chain or a server.
- `server`, `sim` and `web` reuse the same functions. The dashboard therefore draws exactly the curve the gateway quotes.
- Modules depend inward only: adapters (chain, HTTP) call core, and core calls nothing. `index.ts` is the only place that wires modules together.
- Each package is created by the first task that needs it, not ahead of time.

## Risks / Trade-offs

| Risk | Mitigation |
|---|---|
| A 60 s epoch is only about 5 Sepolia blocks, so windows or settlements can land late | Open the next window as soon as the chain reaches the current epoch (a mid-epoch window landed late under buyer load), accept settlement for the previous epoch, and keep the epoch length configurable (120 s fallback) |
| Owner demand above the forecast causes owner misses | P90 forecast plus a policy minimum reserve; owner misses are counted and shown, not hidden |
| Spot-based slippage can be sandwiched on mainnet | Acceptable on testnet; a TWAP or oracle check is future work and is stated in the README |
| The Circle Sepolia USDC faucet limits buyer funds | Keep unit prices in thousandths of a USDC; seed the pool with small amounts |
| All buyers and owners in the demo are our own agents | Say so in the README and the video; show the mechanism metrics, not volume claims |
| Prompts pass through the gateway | Disclose it; a TEE gateway is future work |
| Real providers may forbid resale | The mock `CAP` stands in for a provider that opts in; integrating real sources needs provider permission |
| The ENS parent name is taken | Check in the first hour and pick an alternative; every name is read from config |

## Migration Plan

1. Deploy `CAP` and mint it to the owner wallets.
2. Initialize the `CAP`/USDC v4 pool and add liquidity.
3. Deploy the vault with the policy, fee, agent address, pool key and epoch genesis.
4. Register the ENS names and set the records.
5. Start the server (provider, gateway, planner) and the buyer agents, and point the dashboard at both.

Rollback: every component is on testnet. A broken deployment is replaced by a fresh one, and the new addresses go into config and ENS records.

## Open Questions

- Which ENS parent name is available on Sepolia?
