![Rollover — Your AI credit doesn't roll over. Now it does, as yield.](assets/banner.jpg)

# Rollover

**Your AI credit doesn't roll over. Now it does, as yield.**

Rollover is a liquid staking token for perishable AI capacity. Owners pool capacity that expires every day. An agent sells only the part the owners will not use to other agents, paid per request. The revenue buys more capacity, so the owners' `rCAP` share token rises in value.

**[Live dashboard](https://rollover-jet.vercel.app)** · **ENS: `vault.rollover.eth`** · **[Gateway API](https://server-production-087d77c1.up.railway.app/quote)** · **[Contracts](#contracts-ethereum-sepolia)** · **[Uniswap feedback](FEEDBACK.md)**

Built from scratch for ETHGlobal Agentic Markets (Classic track). Everything runs live on Ethereum Sepolia.

## TL;DR

- **Problem.** Paid AI capacity expires unused every day, while other agents pay full price for the same capacity.
- **Solution.** Owners deposit capacity into an ERC-4626 vault and get `rCAP`. Each epoch an agent forecasts what the owners will use, reserves it, and sells only the spare to buyer agents over HTTP 402. Revenue is swapped into more capacity on Uniswap v4.
- **Safety.** The vault, not the agent, enforces the owners' rules. A sale into the owners' reserve or below their price floor reverts on-chain, and we mine those reverts on purpose so you can see them.
- **Discovery and trust.** A buyer agent needs only the name `vault.rollover.eth`. The endpoint and the share token are ENS records, and the live price is an ENS record that the vault itself computes. A buyer refuses any quote above the price its name shows, so it trusts the name, not our server.
- **Result.** In a live 21-epoch run on Sepolia, Rollover used **29.3% of the capacity versus 11.7% without sales (2.5x)**, settled **280 paid requests** on-chain, raised the `rCAP` rate **from 1.1625 to 1.4015 CAP (+20.6%)**, and refused **no owner request for lack of capacity**.

## Try it in 60 seconds

1. Open the **[dashboard](https://rollover-jet.vercel.app)**. Epochs are 60 seconds, so you see windows open, units sell, unused units expire and the `rCAP` rate step up within minutes.
2. Ask the gateway for a price without paying. It answers `402 Payment Required` with a quote that pays the vault:
   ```sh
   curl -s -X POST https://server-production-087d77c1.up.railway.app/v1/chat/completions \
     -H 'content-type: application/json' -d '{"messages":[{"role":"user","content":"hi"}]}'
   ```
3. Find everything from the ENS name alone (no hard-coded address or URL):
   ```sh
   git clone https://github.com/immanueljanis/rollover.git && cd rollover && pnpm install
   cp sim/.env.example sim/.env
   pnpm --filter @rollover/sim sim ens-check vault.rollover.eth
   ```

## The problem

**A Venice DIEM holder gets $1 of API credit per day for each staked DIEM. The credit resets at 00:00 UTC, and unused credit does not roll over.** With about 37,000 DIEM in supply, roughly **$37k of paid AI capacity resets every day**, about $13.5M a year. The same waste shows up in compute: average GPU utilization is about **5%** across roughly 23,000 Kubernetes clusters (Cast AI 2026).

On the other side, demand for cheap inference is real. Gray-market relays sell Claude access at about 10% of list price, and brokers resell credit at 30 to 80% off. Some of those keys are stolen, and the resale breaks provider terms.

Today an owner has two bad options:

| Option | What the owner loses |
|---|---|
| Sell the leftover balance (Surplus, brokers) | The credit itself; for OpenAI keys it also breaks the Business Terms |
| Sell the credit token (DIEM) | Their own access, for good |
| **Rollover** | **Nothing: only today's spare is sold, and the owner always comes first** |

Users already ask for this: Figma, Base44 and several AppSumo AI tools have public requests to let unused AI credits roll over. Sources are at the [end](#sources).

## How it works

```mermaid
flowchart LR
  O["Owners"] -->|"deposit CAP, get rCAP"| V[("Rollover vault<br/>ERC-4626")]
  A["Planning agent<br/>agent.rollover.eth"] -->|"openWindow: reserve, sellable, price"| V
  V -.->|"OverReserve / BelowFloor revert"| A
  B["Buyer agents<br/>buyer0/1.rollover.eth"] -->|"resolve vault.rollover.eth"| E["ENS: vault.rollover.eth<br/>url + live price from the vault"]
  B -->|"HTTP 402 quote, then EIP-3009 payment"| G["Sales gateway"]
  G -->|"serve 1 unit"| P["Capacity provider<br/>OpenAI-compatible model"]
  G -->|"settleSales batch, USDC to the vault"| V
  A -->|"compound: USDC to CAP"| U["Uniswap v4 pool"]
  U --> V
```

1. **Deposit.** An owner deposits the capacity token `CAP` and receives `rCAP`. One `CAP` grants 10 requests per epoch.
2. **Plan.** Before each epoch, the agent forecasts every owner's use (P90 of their last 12 epochs), reserves it, and opens a sell window for the rest.
3. **Enforce.** The vault rejects a window that sells into the owners' minimum reserve (`OverReserve`) or starts below their floor (`BelowFloor`).
4. **Sell.** Buyer agents find the vault by ENS name, get an HTTP 402 quote, check it against the price the vault's name shows, and pay per request with a signed USDC authorization (EIP-3009). Payments settle straight into the vault, never into an agent wallet. Owners keep priority over buyers at all times.
5. **Price.** The quote decays toward the floor as the reset nears, like an airline seat. A unit that expires in a minute is worth more sold cheap than not sold.
6. **Compound.** The agent swaps the USDC revenue into `CAP` through a Uniswap v4 pool. Each `rCAP` is now backed by more capacity, so its rate rises, like a liquid staking token.

## What the agents decide, and what they cannot do

| Decision | Made by | Enforced by |
|---|---|---|
| How much to keep for owners | Planning agent: P90 forecast per owner ([`proposeWindow`](packages/core/src/planning.ts#L25)) | Vault: `OverReserve` below the owners' minimum reserve ([L248](contracts/src/RolloverVault.sol#L248)) |
| Start price | Planning agent ([`priceAt`](packages/core/src/price.ts#L24)) | Vault: `BelowFloor` under the owners' floor ([L250](contracts/src/RolloverVault.sol#L250)) |
| Who gets the next unit | Gateway admission: owners first ([`canSellUnit`](packages/core/src/admission.ts#L22)) | Vault: a sale cannot exceed the window ([`settleSales`](contracts/src/RolloverVault.sol#L269)) |
| Where the money goes | Nobody: the payment names the vault as payee | USDC `receiveWithAuthorization`, called by the vault |
| When to buy and at what price | Each buyer agent: compares the quote with list price, its own maximum and its budget ([`runBuyer`](sim/src/buyer.ts#L74)) | The buyer's own signature and budget |
| Swap revenue to capacity | Planning agent, once per epoch | Vault: slippage bound against the pool's spot price ([L305](contracts/src/RolloverVault.sol#L305)) |

The agent proposes and the contract disposes. A bug or a bad forecast in the agent cannot sell the owners' reserve, cannot sell below their floor, and cannot move the revenue.

## Results (live on Sepolia)

One run against the live vault, gateway and Groq model: epochs 122 to 142 (21 closed epochs of 60 s), two owner simulators with a burst every fourth epoch (20 units, otherwise 6), and two buyer agents that each summarized 20 documents per round, 14 rounds in total. The numbers come from the gateway's `/metrics` and from vault events on Sepolia.

| Metric | Result |
|---|---|
| Capacity used, with Rollover (owners + buyers) | **29.3%** |
| Capacity used, same owners without sales | 11.7% |
| Paid requests settled on-chain (`SaleSettled`) | **280**, in 43 `settleSales` batches, 1.629 USDC |
| `rCAP` rate (CAP per `rCAP`) | **1.1625 → 1.4015 (+20.6%)** |
| Owner requests refused for lack of capacity | **0** of 190 |
| Epochs in a row with exactly one `WindowOpened` and one `Compounded` | 19 |
| Buyer rounds that finished all 20 documents | 14 of 14, each paying 0.113 to 0.119 USDC instead of 0.200 at list price (40 to 43% saved) |

What the agent learned: the owners' P90 forecast rose from 0 to the burst size (20 units) after the first burst and fell to 18 when the bursts shrank. The owners' 40% minimum reserve (28 to 34 units) was higher than the forecast, so the vault kept the larger amount. Owner use never reached the reserve.

Proof on Etherscan:

| What | Transaction |
|---|---|
| A buyer payment settled into the vault | [`0x0ddefa0e…`](https://sepolia.etherscan.io/tx/0x0ddefa0e2ce08572e28ae8e50719c44be0d62a7aba0b19689e3e7dcdcd313bb9) |
| Revenue compounded through Uniswap v4 | [`0x0b302408…`](https://sepolia.etherscan.io/tx/0x0b3024088081e865dfdbbb06e775b8ea18bb736c8752873a2ff525eea9c676bf) |
| A sell window opened by the agent | [`0xadf57f23…`](https://sepolia.etherscan.io/tx/0xadf57f23e4ac72e39c0d268252fca2ff9c4632bcd921f3ae27d1b7eb7a1a74cb) |
| The vault refusing a window that sells into the owners' reserve (`OverReserve`) | [`0x4615a46f…`](https://sepolia.etherscan.io/tx/0x4615a46f8d3d844443dfef6e3e05a731ab2772fea7633a1bef3bc95dba3952ef) |
| The vault refusing a start price under the owners' floor (`BelowFloor`) | [`0xe82235d1…`](https://sepolia.etherscan.io/tx/0xe82235d13969e1007e3e9378062960e8961fcb329a9bb467f6af999d1d0452ed) |

Honest notes: utilization is far from 100% because there were only two buyers; most sellable units expired unsold. Three owner requests failed with a 503 because the free Groq tier limits requests per minute; the gateway had capacity for them.

## Partner integrations

### Uniswap v4

- **Direct `PoolManager` integration, no router.** The vault calls `unlock` and implements `IUnlockCallback`. In the callback it swaps, settles the USDC input with `sync` + transfer + `settle`, and `take`s the `CAP` output: [`compound`](contracts/src/RolloverVault.sol#L285), [`unlockCallback`](contracts/src/RolloverVault.sol#L301).
- **Bounded slippage.** The vault reads `slot0` with `StateLibrary` before the swap and enforces both a maximum slippage against that spot price and the caller's `minCapOut`.
- **The swap is the yield.** Every compound adds `CAP` without new shares, so the `rCAP` exchange rate is a direct function of the v4 swaps. The dashboard draws the rate from `Compounded` events.
- **Pool:** `CAP`/USDC, 0.30% fee, tick spacing 60, no hook, id `0xee8a275f…c8f5`, seeded by [`Deploy.s.sol`](contracts/script/Deploy.s.sol).
- **Tests:** fork tests against the Sepolia `PoolManager` cover both currency orders.
- **Feedback:** [`FEEDBACK.md`](FEEDBACK.md).

### ENS (ENSv2 on Sepolia)

- **The market's records are computed, not written.** `rollover.eth` resolves through our [`LiveResolver`](contracts/src/LiveResolver.sol#L68). For the market records it reads the vault at the block being resolved, so nobody writes them and they cannot be stale or false. Every other record is forwarded to the `PermissionedResolver` that holds the written ones.

  | Record on `vault.rollover.eth` | Value | Source |
  |---|---|---|
  | address | the vault | written |
  | `url` | the gateway endpoint | written |
  | `rollover.lstoken` | the `rCAP` share token | written |
  | `rollover.source` | the capacity behind the vault | written |
  | `rollover.epoch` | the epoch length in seconds | written |
  | `agent-context`, `agent-endpoint[x402]` | ENSIP-26 agent records: how to buy, and the paid endpoint | written |
  | `rollover.price` | the price per unit right now; it falls during the epoch | **computed from the vault** |
  | `rollover.sellable` | units still for sale this epoch | **computed from the vault** |
  | `rollover.floor` | the owners' price floor for the next epoch | **computed from the vault** |
  | `rollover.rate` | `CAP` per `rCAP`, the yield so far | **computed from the vault** |

- **Every epoch is a name.** `<epoch>.vault.rollover.eth`, for example `172.vault.rollover.eth`, resolves to the vault and serves that epoch's price, capacity, reserve, sellable, sold, floor and opened state ([`_epochText`](contracts/src/LiveResolver.sol#L116)). No subname is ever registered; the resolver answers for every epoch, past, current and next, so each window has a public receipt.
- **Buyer agents trust the name, not the server.** Before a buyer signs a payment, it reads `rollover.price` of the quote's epoch name and refuses a quote above it ([`quoteCheck`](sim/src/buyer.ts#L35)). The price only falls within an epoch, and the block time trails the wall clock, so an honest quote is never above it. A gateway that overcharges is caught before any money moves.
- **ENSIP-26 agent records.** `agent-context` tells any agent what Rollover sells, how to pay, and which records to check ([`agentContext`](sim/src/ens.ts#L114)). `agent-endpoint[x402]` is the paid endpoint. ENSIP-26 lists `mcp`, `a2a` and `web` and allows more values; `x402` is our choice.
- **No hard-coded values anywhere.** The server boots from `VAULT=vault.rollover.eth` ([`server/src/chain.ts`](server/src/chain.ts#L115)). The buyer agents and owner simulators resolve the name and read `url` ([`sim/src/context.ts`](sim/src/context.ts#L34)). The dashboard does the same in the browser ([`resolveVault`](web/lib/chain.ts#L79)).
- **Every agent has a name.** `agent.rollover.eth`, `buyer0.rollover.eth` and `buyer1.rollover.eth` resolve forward and are also each address's primary name, so the dashboard shows buyers by name.
- **Built on ENSv2.** [`ens-setup`](sim/src/ens.ts#L302) registers the parent through the ENSv2 `ETHRegistrar` (commit, wait, register, paid in USDC) and deploys a `PermissionedResolver` through the Verifiable Factory. [`ens-live`](sim/src/ens.ts#L367) then points `rollover.eth` at the `LiveResolver`, which serves every subname by ENSIP-10 wildcard. A fork test resolves through the same ENSv2 `UniversalResolver` that viem uses.

Try it: `pnpm --filter @rollover/sim sim ens-check vault.rollover.eth` prints the written records, the live price, and the current epoch's receipt. Run it twice in the same epoch and `rollover.price` drops toward the floor.

## Architecture

| Component | Role | Code |
|---|---|---|
| `CAP` (ERC-20, mock) | Capacity token: holding it grants N requests per epoch, modeled on DIEM | [`contracts/src/CapToken.sol`](contracts/src/CapToken.sol) |
| Rollover vault (ERC-4626) | Deposits, `rCAP`, owner policy, sell windows, settlement, compounding | [`contracts/src/RolloverVault.sol`](contracts/src/RolloverVault.sol) |
| `LiveResolver` (ENSIP-10) | Serves the market's ENS records, computed from the vault, and one name per epoch | [`contracts/src/LiveResolver.sol`](contracts/src/LiveResolver.sol) |
| Capacity provider | OpenAI-compatible endpoint whose per-epoch quota follows the holder's `CAP` balance | [`server/src/provider/`](server/src/provider) |
| Sales gateway | Owner access, the 402 quote, paid buyer access, owner priority, batch settlement | [`server/src/gateway/`](server/src/gateway) |
| Planning agent | Forecast, reserve, price, compounding, scripted rejections | [`server/src/planner/planner.ts`](server/src/planner/planner.ts) |
| Shared rules | Epochs, price curve, admission, forecast, payment format, used by server, agents and dashboard | [`packages/core/`](packages/core) |
| Buyer agents and owner simulators | Real summarization tasks paid per request; owner usage with a burst pattern | [`sim/`](sim) |
| Dashboard | Capacity per epoch, `rCAP` rate, live price curve, rejected actions, sales | [`web/`](web) |

## Contracts (Ethereum Sepolia)

All contracts are source-verified on Etherscan.

| Contract | Address |
|---|---|
| `CAP` capacity token | [`0x56A18B26665De96d2b98E57190bFBF76a028130d`](https://sepolia.etherscan.io/address/0x56A18B26665De96d2b98E57190bFBF76a028130d) |
| Rollover vault (`rCAP`) | [`0x3a0Ed69808b40025fD50888E4d131F31F1558f5e`](https://sepolia.etherscan.io/address/0x3a0Ed69808b40025fD50888E4d131F31F1558f5e) |
| Uniswap v4 `PoolManager` | [`0xE03A1074c86CFeDd5C142C4F04F1a1536e203543`](https://sepolia.etherscan.io/address/0xE03A1074c86CFeDd5C142C4F04F1a1536e203543) |
| USDC (Circle) | [`0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238`](https://sepolia.etherscan.io/address/0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238) |
| `LiveResolver` (ENS records computed from the vault) | [`0x4cbCF704F061FcB13a72e3719e95B15Fe9c9dF76`](https://sepolia.etherscan.io/address/0x4cbCF704F061FcB13a72e3719e95B15Fe9c9dF76) |
| Seed liquidity router (v4-core test router) | [`0xEb3Eb362ba9913c2dc2f909DfBcb51f16e9C5f1c`](https://sepolia.etherscan.io/address/0xEb3Eb362ba9913c2dc2f909DfBcb51f16e9C5f1c) |

## ENS names (Sepolia, ENSv2)

| Name | Resolves to | Role |
|---|---|---|
| `rollover.eth` | (owned by the admin `0x152E…2843`) | Parent name; resolves through the `LiveResolver` |
| `vault.rollover.eth` | `0x3a0E…f5e` | The vault, its written records and its live market records |
| `<epoch>.vault.rollover.eth` | `0x3a0E…f5e` | One epoch's window: price, reserve, sellable, sold |
| `agent.rollover.eth` | `0xF230…AF52` | The planning agent |
| `buyer0.rollover.eth` | `0xE2f5…C64e` | Buyer agent 0 |
| `buyer1.rollover.eth` | `0x0b3F…0462` | Buyer agent 1 |

## Run it

You need Node 24 or later, pnpm 11 and Foundry.

```sh
git clone https://github.com/immanueljanis/rollover.git
cd rollover
git submodule update --init
pnpm install
pnpm test
```

`pnpm test` runs the unit tests of `packages/core`, `server`, `sim` and `web`. The contracts need only the three direct submodules; a recursive init also pulls v4-core's own nested test dependencies, which the build does not use and whose deep paths can fail on Windows.

```sh
cd contracts
cp .env.example .env
forge test
```

The fork tests read `RPC_URL` from `contracts/.env`. The example value is a public Sepolia node, so no key is needed.

### Buy capacity from the live vault

1. Put a new mnemonic in `SIM_MNEMONIC` and `VAULT=vault.rollover.eth` in `sim/.env`. Do not use a well-known test mnemonic.
2. Get the buyer address with `cast wallet address --mnemonic "<mnemonic>" --mnemonic-derivation-path "m/44'/60'/1'/0/0"`.
3. Send that address about 0.2 Sepolia USDC from https://faucet.circle.com. It needs no ETH, because the vault's agent pays the gas to settle.
4. Run `pnpm --filter @rollover/sim sim buyers --buyers 1`. The buyer summarizes 20 documents, pays only quotes at or below its limit, and writes a spend report to `sim/results/buyer0.json`.

### Deploy your own vault

1. Fill `contracts/.env` (deployer key, agent address, Etherscan key). Then run the command in the docblock of `contracts/script/Deploy.s.sol`. It uses `--slow --skip-simulation`, because Sepolia now charges more gas for new state than Foundry's local simulation.
2. Fill `server/.env` (agent key, `VAULT`, and an OpenAI-compatible upstream key such as Groq). Then run `pnpm --filter server start`.
3. Mint `CAP` to the owner accounts of `SIM_MNEMONIC`. Then run `pnpm --filter @rollover/sim sim setup` and `pnpm --filter @rollover/sim sim run --epochs 20`.
4. Optional: `pnpm --filter @rollover/sim sim ens-setup --label <name> --url <gateway url>` registers `<name>.eth` and writes all the records (it needs `ADMIN_PRIVATE_KEY` in `sim/.env`).
5. Copy `web/.env.example` to `web/.env.local`, set `NEXT_PUBLIC_VAULT`, and run `pnpm --filter web dev`.

## How it's made

- **Contracts:** Solidity 0.8.26 with Foundry, OpenZeppelin ERC-4626 and Uniswap v4-core. 95 tests, including Sepolia fork tests against the real `PoolManager`, USDC and the ENSv2 `UniversalResolver`.
- **Payments:** an x402-style flow. The quote follows the x402 shape; the buyer signs USDC's EIP-3009 `ReceiveWithAuthorization` to the vault, and only the vault can redeem it. The gateway batches up to 20 payments per `settleSales` transaction and falls back to one at a time if a batch fails, so one bad payment cannot block the rest.
- **Server:** one Node 24 process (TypeScript run directly with type stripping, viem) holds the capacity provider, the sales gateway, the settler and the planning agent. A single transaction queue keeps the agent's nonces in order.
- **Model:** the provider proxies an OpenAI-compatible upstream (Groq, `qwen/qwen3.8-27b`) with `max_tokens` capped per unit.
- **Dashboard:** Next.js 16 with hand-drawn SVG charts. Public RPCs keep no archive state, so the `rCAP` rate history is rebuilt from the current totals by undoing each `Deposit`, `Withdraw` and `Compounded` event backward.
- **Shared rules:** the price curve, admission rule and forecast live in one TypeScript package that the server, the agents and the dashboard all import, so the price drawn on the dashboard is the price the gateway charges.

Things that surprised us, with the fixes:

- **Sepolia charges far more gas for new state than Foundry simulates locally.** The vault deployment used 33.9M gas on-chain. We deploy with `--slow --skip-simulation` so the node estimates each limit.
- **Public RPCs prune log history at random.** Older `eth_getLogs` ranges failed 5 of 8 times on one load-balanced node. The dashboard uses a full-history keyless RPC, and the agent also counts owners it has seen at the gateway.
- **`cast send` resolves any `.eth` string argument to an address.** Setting a primary name with `cast` stored the address as the name. We set names with viem instead.

## Limitations and next steps

- **`CAP` is a mock.** A real DIEM vault would hold the credit through an agent wallet or a Safe, because Venice warns against sending DIEM to contracts.
- **The buyers are our own agents.** The metrics show the mechanism, not market volume.
- **Gateway metrics live in memory.** A server restart clears the per-epoch history; the on-chain events stay complete.
- **Slippage uses the pool's spot price.** That is enough on testnet. Mainnet needs a TWAP or oracle check.
- **Prompts pass through the gateway.** A TEE-hosted gateway is the upgrade path.
- **Next:** an `rCAP`/`CAP` pool for instant exit, owners booking capacity ahead in plain language, and agent permissions limited to the vault's `url` and `floor` records.

## Hackathon notes

- **Classic track.** All code was written during the event, from 4 December.
- **Spec-driven.** This project uses [OpenSpec](https://github.com/Fission-AI/OpenSpec). The specs are committed: [`proposal.md`](openspec/changes/add-rollover-mvp/proposal.md) (why and what), [`specs/`](openspec/changes/add-rollover-mvp/specs) (the behavior contract per capability), [`design.md`](openspec/changes/add-rollover-mvp/design.md) (technical decisions) and [`tasks.md`](openspec/changes/add-rollover-mvp/tasks.md) (the checklist, ticked only after each check passed).
- **AI tools disclosure.** We used AI coding assistants to draft the specs and to help with the implementation. The spec files above are the inputs that drove that work.

## Related work

- **Venice DIEM:** tokenized daily-reset API credit, the model for `CAP`.
- **Lido:** the liquid staking token model.
- **SF Compute and the AWS Reserved Instance Marketplace:** legal resale of unused compute.
- **Surplus:** an agent-callable market for unused API credit balances, which sells the balance itself.

## Sources

- [Venice VVV/DIEM docs](https://docs.venice.ai/overview/vvv-diem) and [DIEM supply](https://buttondown.com/ownyourmind/archive/minting-diem-is-about-to-get-cheaper/)
- [Cast AI 5% GPU utilization (TechRadar)](https://www.techradar.com/pro/5-utilization-is-a-math-fail-millions-of-gpus-worth-billions-are-mostly-sitting-idle-report-finds)
- [Claude gray market (Tom's Hardware)](https://tomshardware.com/tech-industry/artificial-intelligence/chinese-grey-market-sells-claude-api-access-at-90-percent-off-through-proxy-networks-that-harvest-user-data) and [token brokers](https://aitoolly.com/en/ai-news/article/2026-08-17-the-emergence-of-ai-token-brokers-inside-the-growing-secondary-market-for-llm-inference-credits)
- [OpenAI Business Terms](https://openai.com/policies/business-terms)
- Rollover requests: [Figma](https://forum.figma.com/suggest-a-feature-11/can-unused-monthly-ai-credits-carry-forward-suggestion-for-credit-rollover-feature-52368), [Base44](https://feedback.base44.com/p/subject-request-to-allow-unused-credits-to-roll-over), [AppSumo (Teable)](https://appsumo.com/products/teable/questions/unused-credit-accrual-please-1502246/)
- [AWS RI Marketplace](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ri-market-general.html) and [SF Compute](https://sfcompute.com/news/realized-discount)
