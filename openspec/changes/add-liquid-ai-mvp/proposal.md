# Proposal

## Why

AI capacity that resets on a schedule expires unused every day. Examples are daily API credit such as Venice DIEM, rate-limited plans, GPU hours and self-hosted model endpoints. At the same time, other agents pay list price for the same capacity. No legal channel lets an owner sell only today's spare capacity while keeping their own access. Liquid AI fills that gap with a liquid staking token for perishable AI capacity. Agents can pay per call now (x402), and daily-reset capacity already exists as an on-chain token (DIEM), so the timing is right.

## What Changes

- Add a vault that takes deposits of a capacity token and mints a liquid share token (`lqCAP`). The share's exchange rate rises as sales revenue is compounded.
- Add per-epoch sell windows. The vault rejects any window that sells into the owners' reserve, and any price below the owners' floor.
- Add a mock capacity provider. A holder's quota per epoch comes from its capacity token balance, and unused quota expires at each epoch reset.
- Add a sales gateway. Owners use their own allowance first. Buyer agents pay per request with signed USDC authorizations that settle into the vault, never into an agent wallet.
- Add sell planning. An agent forecasts owner usage, proposes the reserve, and quotes a price that decays toward the epoch reset.
- Add revenue compounding. Vault USDC is swapped to the capacity token through a Uniswap v4 pool with a slippage bound.
- Add seller discovery through ENS names and text records. Buyer agents hold no hard-coded endpoints.
- Add demo buyer agents and a dashboard that shows capacity use, the exchange rate and rejected actions.

## Capabilities

### New Capabilities
- `capacity-vault`: deposits, redemptions, the `lqCAP` share accounting, the owner policy (minimum reserve, price floor) and the limits on the agent role.
- `sale-windows`: on-chain per-epoch sell windows and per-sale settlement, with the over-reserve, below-floor and sold-out rejections.
- `capacity-gateway`: the mock capacity provider that grants quota per epoch from a capacity token balance and expires the unused quota.
- `capacity-sales`: owner access and paid buyer access, owner priority, and payment settlement into the vault.
- `sell-planning`: the owner usage forecast, the reserve proposal and the decaying price quote.
- `revenue-compounding`: conversion of vault sales revenue into more capacity token, which raises the share exchange rate.
- `seller-discovery`: ENS names and records that publish each vault's endpoint and parameters.
- `buyer-agent`: demo agents that discover sellers, compare prices and pay per request within a budget.
- `vault-dashboard`: the read-only view of capacity use, sales, the exchange rate and rejected actions.

### Modified Capabilities
None. This is the first change in the project.

## Impact

- New smart contracts on Ethereum Sepolia: a mock capacity token and the vault.
- New off-chain services: the mock provider, the sales gateway with the planning loop, the buyer agents and the dashboard.
- External dependencies:
  - Uniswap v4 on Sepolia (PoolManager `0xE03A1074c86CFeDd5C142C4F04F1a1536e203543`)
  - ENS on Sepolia
  - Circle USDC on Sepolia with EIP-3009
  - an OpenAI-compatible model upstream for the mock provider
- Partner prizes targeted: Uniswap and ENS.
