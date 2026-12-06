# Tasks

## 1. Setup

- [x] 1.1 Create `contracts/` (Foundry), `server/` (TypeScript) and `web/` (Next.js) in one pnpm workspace, and verify that `forge build` and `pnpm -r build` both succeed
- [x] 1.2 Add one `.env.example` per deployable unit as listed in design D13 (no per-actor keys; the deployer key is a throwaway Sepolia key in the gitignored `.env`), and add a typed config loader in `server/`. Verify that `git check-ignore` matches each `.env` and that the server fails fast with the missing variable's name
- [x] 1.3 Confirm the Sepolia USDC address supports `receiveWithAuthorization` by reading its bytecode or ABI, and record the address in `.env.example`

## 2. Capacity token and vault (capacity-vault)

- [x] 2.1 Implement the `CAP` ERC-20, mintable by the admin, and verify with a Foundry test that only the admin can mint
- [x] 2.2 Implement the ERC-4626 vault with `CAP` as the asset, `rCAP` shares and a decimals offset, and verify the deposit and redeem scenarios with Foundry tests
- [x] 2.3 Add the owner policy (minimum reserve in bps, floor) with next-epoch activation and admin-only updates, and verify both policy scenarios with tests
- [x] 2.4 Add the agent role and prove that no agent call can move vault assets, and verify with an invariant test in which the fuzzer calls every vault function as the agent and the vault's CAP never decreases
- [x] 2.5 Add the epoch math and the capacity view, and verify epoch boundaries and capacity with tests (the snapshot at window open is verified in 3.1)

## 3. Sell windows and settlement (sale-windows)

- [x] 3.1 Implement `openWindow` with `WindowExists`, `EpochClosed`, `OverReserve` and `BelowFloor` and a capacity snapshot, and make a policy change skip epochs whose window is already open. Verify each revert, the `WindowOpened` event, the snapshot scenario (deposit after the window opens) and the policy-after-open scenario with tests
- [x] 3.2 Implement `settleSales` through `receiveWithAuthorization` with an EIP-3009 mock token in tests, and verify the sale, sold-out, wrong-recipient and below-floor scenarios
- [x] 3.3 Make the batch all-or-nothing and accept the just-ended epoch, and verify with a test in which a batch containing one bad sale leaves the sold count unchanged

## 4. Compounding (revenue-compounding)

- [x] 4.1 Implement `compound` through `PoolManager.unlock` (swap, settle, take) with the protocol fee, and verify with a Sepolia fork test that total assets rise by the `CAP` received
- [x] 4.2 Add the slippage checks (`minOut` and `maxSlippageBps` against `slot0`) and the 10% fee cap, and verify the `SlippageExceeded` scenario with fork tests and the fee-cap scenario with a unit test
- [x] 4.3 Verify with a fork test that the exchange rate goes from 1.000 to about 1.020 after a compound that adds 2% to total assets

## 5. Deployment

- [x] 5.1 Write a deploy script for `CAP`, pool initialization with liquidity, and the vault with policy, fee, agent and pool key, and verify that it runs against Sepolia and that the contracts show on the explorer
- [x] 5.2 Record the deployed addresses in the README contracts table, and verify each link opens the right contract

## 6. Mock capacity provider (capacity-gateway)

- [x] 6.1 Implement per-epoch quotas from `CAP` balances with in-memory counters and reset, and verify the quota and expiry scenarios with unit tests
- [x] 6.2 Proxy OpenAI-compatible chat completions to the configured upstream with `max_tokens` capped, return 429 with the seconds until reset when the quota is empty, and verify with a `curl` against the running server
- [x] 6.3 Expose the list price and epoch length, and verify the pricing response with a `curl`

## 7. Sales gateway (capacity-sales)

- [x] 7.1 Implement owner access with signature authentication and per-owner allowances, and verify both owner scenarios with unit tests
- [x] 7.2 Implement the 402 quote with the vault as recipient, and verify the unpaid-request scenario with a `curl`
- [x] 7.3 Implement the paid path (verify the authorization, serve, then queue for settlement) and skip settlement on upstream failure, and verify the served, upstream-failure and underpaid scenarios with tests
- [x] 7.4 Implement the buyer admission rule (owner priority) and the 409 sold-out reply, and verify the reserve scenario numbers (capacity 100, reserve 55, owners used 20, sold 25) with a unit test
- [x] 7.5 Implement the batch settler, which calls `settleSales` about every 15 s, and the per-epoch metrics endpoint, and verify after one live Sepolia epoch that metrics match the `SaleSettled` events

## 8. Sell planning (sell-planning)

- [x] 8.1 Implement the P90 forecast with the new-owner rule, and verify the forecast scenarios with unit tests
- [x] 8.2 Implement the reserve proposal and the decaying price curve, and verify the reserve and price-near-reset scenarios with unit tests
- [x] 8.3 Run the loop: open window N+1 as soon as the chain reaches epoch N, retry once on `OverReserve` with the minimum reserve, compound each epoch, and verify that 5 live Sepolia epochs each have one `WindowOpened` and one `Compounded`
- [x] 8.4 Record per-epoch forecast vs actual, sell-through, owner misses and baseline expiry, and verify the record of a finished epoch through the metrics endpoint
- [x] 8.5 Add the scripted rejection mode that sends one over-reserve and one below-floor window with an explicit gas limit, and verify both reverts are mined and visible on the explorer

## 9. ENS discovery (seller-discovery)

- [x] 9.1 Register the parent name on Sepolia and create subnames for the vault, the planning agent and each buyer agent, and verify each resolves to the right address
- [x] 9.2 Set the vault text records (`url`, `rollover.lstoken`, `rollover.source`, `rollover.epoch`, `rollover.floor`) and the primary names for the agents, and verify with a read script that only uses the vault name as input
- [x] 9.3 Update the floor record when the policy changes, and verify that the record matches the on-chain policy before the next epoch
- [x] 9.4 Deploy a resolver that computes `rollover.price`, `rollover.sellable`, `rollover.floor` and `rollover.rate` from the vault and serves one name per epoch, point the parent name at it, and verify through the ENSv2 UniversalResolver that the live price matches the vault and the written records still resolve
- [x] 9.5 Make the buyer agent refuse a quote above the epoch name's on-chain price, and verify with a test that an inflated quote is refused and live that honest quotes are paid
- [x] 9.6 Publish the ENSIP-26 `agent-context` and `agent-endpoint[x402]` records on the vault name, and verify them with `ens-check`

## 10. Buyer agents and owner simulators (buyer-agent)

- [x] 10.1 Implement a buyer agent that discovers the vault by ENS name, runs a summarization task with a real model call per document, and verify that 20 documents give 20 stored results
- [x] 10.2 Add the price comparison against the list price and the agent maximum, plus the budget limit, and verify the cheaper, above-maximum and budget scenarios with unit tests
- [x] 10.3 Add the end-of-run spend report, and verify it against the `SaleSettled` events of the run
- [ ] 10.4 Add owner usage simulators with a repeating burst pattern, and verify that the forecast reserve follows the pattern over 10 epochs

## 11. Dashboard (vault-dashboard)

- [x] 11.1 Build the per-epoch capacity bars (owner, sold, expired, baseline), and verify them in a browser against the metrics of three finished epochs
- [x] 11.2 Build the exchange-rate chart from `Compounded` events, and verify that the change shown since the first deposit matches `convertToAssets`
- [x] 11.3 Build the live price curve with list price and current-time marker, and verify that the shown quote equals the gateway's 402 quote
- [x] 11.4 Build the rejected-actions log with explorer links and the owner-miss indicator, and verify that both scripted reverts appear with working links

## 12. Integration and submission

- [x] 12.1 Run the full system for 20 epochs with two owners and two buyers, and verify that utilization rises over the no-sale baseline, there are 0 owner misses, and the `rCAP` rate rises
- [ ] 12.2 Write `FEEDBACK.md` from the team's real experience with the Uniswap v4 integration, and verify that it is committed and that the Uniswap feedback form is submitted
- [ ] 12.3 Update the README with the live demo link, the contract addresses, the ENS names and the run instructions, and verify each instruction on a clean clone
- [ ] 12.4 Record the 2 to 4 minute demo video (720p or higher, human voice), and verify that it shows one allowed sale, both rejections and the rising rate

## 13. Stretch (only after group 12 is complete)

- [ ] 13.1 Add an `rCAP`/`CAP` v4 pool for instant exit, and verify with a swap on Sepolia
- [ ] 13.2 Add LLM parsing of owner booking requests into reserve bookings enforced by the gateway, and verify that a booking raises the next window's reserve
- [ ] 13.3 Restrict the agent key to the vault's `rollover.floor` and `url` ENS records with access control, and verify that the agent cannot change any other record

## Workflow follow-up

- Archive the change after the submission deadline with `openspec archive add-rollover-mvp`.
- Verify that the archived specs are in `openspec/specs/` with `openspec list --specs`.
