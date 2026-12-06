# Rollover

**Your AI credit doesn't roll over. Now it does, as yield.**

A liquid staking token for perishable AI capacity.

AI capacity that resets on a schedule expires unused every day. Examples are daily API credit, rate-limited plans, GPU hours and self-hosted model endpoints. Rollover lets owners pool that capacity in a vault and receive `rCAP`, a liquid share token. An agent sells only the capacity the owners will not use to other agents, paid per request. The revenue is compounded into more capacity, so the `rCAP` exchange rate rises, the same way a liquid staking token's rate does.

Built for ETHGlobal Agentic Markets (Classic track).

## Live demo (Ethereum Sepolia)

- **Dashboard:** https://rollover-jet.vercel.app
- **Vault:** `vault.rollover.eth`. Its ENS records give everything a buyer needs: the gateway `url`, the share token, the capacity source, the epoch length and the floor.
- **Gateway and planning agent:** https://server-production-087d77c1.up.railway.app (found through the `url` record). Try `GET /quote`, `GET /metrics` and `GET /rejections`. A `POST /v1/chat/completions` without payment returns the 402 quote.

Epochs are 60 seconds long, so a full cycle (window opened, units sold, unused units expired, revenue compounded) is visible within a few minutes.

## The problem

- Daily-reset credit is use-it-or-lose-it. One example is Venice DIEM, where one staked DIEM gives $1 of API credit per day, the credit resets at 00:00 UTC, and unused credit does not roll over.
- Provisioned GPU capacity is mostly idle. Cast AI's 2026 report measured about 5% average GPU utilization across roughly 23,000 Kubernetes clusters.
- Buyers want cheaper inference. Today a gray market of relays and resold keys serves that demand, often against provider terms.
- Selling leftover credit outright (resale brokers) or selling the credit token itself removes the owner's access. No product lets an owner sell only today's spare capacity and keep using their own.

## How it works

1. **Deposit.** An owner deposits the capacity token (`CAP`) into the vault and receives `rCAP` shares.
2. **Plan.** Each epoch, the Rollover agent forecasts every owner's usage and reserves it. It opens a sell window for the rest.
3. **Enforce.** The vault rejects a window that sells into the owners' minimum reserve (`OverReserve`), and any price below the owners' floor (`BelowFloor`).
4. **Sell.** Buyer agents find the vault through its ENS name, receive an HTTP 402 quote, and pay per request with a signed USDC authorization. Payments settle into the vault, never into an agent wallet. Owners always keep priority.
5. **Price.** The quote decays toward the floor as the epoch reset approaches. A unit that expires in a minute is worth more sold cheap than not sold.
6. **Compound.** Revenue is swapped into `CAP` through a Uniswap v4 pool, so each `rCAP` share is backed by more capacity.

## Architecture

| Component | Role |
|---|---|
| `CAP` (ERC-20, mock) | Capacity token: holding it grants N inference requests per epoch, modeled on DIEM |
| Rollover vault (ERC-4626) | Deposits, `rCAP` shares, owner policy, sell windows, sale settlement, compounding |
| Mock provider | OpenAI-compatible endpoint whose quota per holder follows the `CAP` balance and resets each epoch |
| Sales gateway | Owner access, the 402 quote, paid buyer access, owner priority, batch settlement |
| Planning agent | Owner demand forecast (P90), reserve proposal, decaying price, compounding |
| Buyer agents | Run real summarization tasks, compare prices and pay per request within a budget |
| Dashboard | Capacity per epoch (owner / sold / expired), `rCAP` rate, price curve, rejected actions |

## Contracts (Ethereum Sepolia)

| Contract | Address |
|---|---|
| `CAP` capacity token | [`0x56A18B26665De96d2b98E57190bFBF76a028130d`](https://sepolia.etherscan.io/address/0x56A18B26665De96d2b98E57190bFBF76a028130d) |
| Rollover vault (`rCAP` shares) | [`0x3a0Ed69808b40025fD50888E4d131F31F1558f5e`](https://sepolia.etherscan.io/address/0x3a0Ed69808b40025fD50888E4d131F31F1558f5e) |
| Uniswap v4 `PoolManager` | [`0xE03A1074c86CFeDd5C142C4F04F1a1536e203543`](https://sepolia.etherscan.io/address/0xE03A1074c86CFeDd5C142C4F04F1a1536e203543) |
| USDC (Circle) | [`0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238`](https://sepolia.etherscan.io/address/0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238) |
| Seed liquidity router (v4-core test router) | [`0xEb3Eb362ba9913c2dc2f909DfBcb51f16e9C5f1c`](https://sepolia.etherscan.io/address/0xEb3Eb362ba9913c2dc2f909DfBcb51f16e9C5f1c) |

The CAP/USDC pool has the id `0xee8a275fad78fc4f8d4824b21974787496f173757303badea131aeb1eec7c8f5` (0.30% fee, tick spacing 60, no hook). It opened at 1 CAP = 1 USDC with 10 USDC of seed liquidity.

## ENS names (Sepolia, ENSv2)

| Name | Resolves to | Role |
|---|---|---|
| `rollover.eth` | (owned by the admin `0x152E…2843`) | Parent name; its resolver serves every subname |
| `vault.rollover.eth` | `0x3a0E…f5e` | The vault; text records `url`, `rollover.lstoken`, `rollover.source`, `rollover.epoch`, `rollover.floor` |
| `agent.rollover.eth` | `0xF230…AF52` | The planning agent |
| `buyer0.rollover.eth` | `0xE2f5…C64e` | Buyer agent 0 |
| `buyer1.rollover.eth` | `0x0b3F…0462` | Buyer agent 1 |

Each name is also the primary (reverse) name of its address, so the dashboard and the explorer show names instead of addresses. When the owners change the floor, `ens-sync` rewrites `rollover.floor` before the new policy's epoch starts.

## Repository layout

| Path | Contents |
|---|---|
| `contracts/` | Foundry: `CAP`, `RolloverVault`, the deploy script, unit tests and Sepolia fork tests |
| `packages/core/` | Shared rules: epochs, price curve, admission, P90 forecast, payment encoding |
| `server/` | Mock provider, sales gateway, batch settler and planning agent, in one Node process |
| `sim/` | Owner usage simulators, buyer agents and the ENS commands |
| `web/` | The Next.js dashboard |

## Run it

You need Node 24 or later, pnpm 11 and Foundry.

```sh
git clone https://github.com/immanueljanis/rollover.git
cd rollover
git submodule update --init
pnpm install
pnpm test
```

The contracts need only the three direct submodules. A recursive init also pulls v4-core's own nested test dependencies, which the build does not use and whose deep paths can fail on Windows.

`pnpm test` runs the unit tests of `packages/core`, `server`, `sim` and `web`. For the contracts:

```sh
cd contracts
cp .env.example .env
forge test
```

The fork tests read `RPC_URL` from `contracts/.env`. The example value is a public Sepolia node, so no key is needed.

### Read the live vault from its ENS name

```sh
cp sim/.env.example sim/.env
pnpm --filter @rollover/sim sim ens-check vault.rollover.eth
```

This prints the vault address and all its text records. It is read-only.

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

## Partner integrations

- **Uniswap v4.** The vault compounds revenue by swapping USDC to `CAP` through a v4 pool, with a direct `PoolManager.unlock` callback and bounded slippage.
- **ENS.** Each vault is an ENS name whose records publish its endpoint, share token, capacity source, epoch length and price floor. Buyer agents start from the name alone, with no hard-coded values. Every agent has its own ENS name.

## Spec-driven development

This project uses [OpenSpec](https://github.com/Fission-AI/OpenSpec). The specs are committed in `openspec/`:

- `openspec/changes/add-rollover-mvp/proposal.md`: why and what
- `openspec/changes/add-rollover-mvp/specs/`: the behavior contract per capability
- `openspec/changes/add-rollover-mvp/design.md`: technical decisions
- `openspec/changes/add-rollover-mvp/tasks.md`: the implementation checklist

## AI tools disclosure

We used AI coding assistants to draft the specs and to help with the implementation. The spec files above are the inputs that drove that work.

## Related work

- **Venice DIEM:** tokenized daily-reset API credit. It is the model for `CAP`.
- **Lido:** the liquid staking token model.
- **SF Compute and the AWS Reserved Instance Marketplace:** legal resale of unused compute.
- **Surplus:** an agent-callable market for unused API credit balances.
