# Uniswap v4 feedback

Feedback from building Rollover for ETHGlobal Agentic Markets. Rollover is an ERC-4626 vault for perishable AI capacity. It swaps its USDC sales revenue into its capacity token (`CAP`) through a Uniswap v4 pool, so its `rCAP` share rate rises.

## What we built with v4

- **Direct integration.** The vault calls `PoolManager.unlock` itself and implements `IUnlockCallback` (`contracts/src/RolloverVault.sol`). In the callback it does `swap`, then `sync` + transfer + `settle` for USDC, then `take` for `CAP`. It uses no router and no Permit2.
- **Slippage check.** The vault reads the price with `StateLibrary.getSlot0` before the swap and enforces two limits: a maximum slippage against that spot price, and the caller's `minCapOut`.
- **Pool.** The `CAP`/USDC pool has a 0.30% fee, tick spacing 60 and no hook. We seeded it on Sepolia with a narrow range (±1,200 ticks around 1 CAP = 1 USDC), using `PoolModifyLiquidityTest` and `LiquidityAmounts` from the v4-core repository.
- **Tests.** Fork tests run against the Sepolia `PoolManager` (`0xE03A1074c86CFeDd5C142C4F04F1a1536e203543`). They cover both currency orders, because the order of `CAP` and USDC depends on the `CAP` address.

## What worked well

- `unlock` with a callback was the right shape for a vault. All the accounting happens in one callback, and an unbalanced delta reverts the whole call, so a bug cannot leave the vault with half a swap.
- `StateLibrary` made reading `slot0` and liquidity from the singleton simple, without a separate lens contract.
- The Sepolia `PoolManager` deployment worked the same as our local tests once we forked at the chain head.

## What was hard

1. **Settling an ERC-20 input.** The order `sync(currency)`, then transfer, then `settle()` is not obvious from the interface alone. A short "pay an ERC-20 from a contract inside `unlockCallback`" example in the docs would make this faster to get right.
2. **Delta signs.** `swap` returns a `BalanceDelta` from the caller's point of view: negative is owed to the pool, positive is owed to the caller. With `zeroForOne` depending on the address order of the two tokens, we wrote a helper that maps `amount0`/`amount1` to "USDC paid" and "CAP received". A small library function like this in v4-core or v4-periphery would help.
3. **Currency order drives everything.** `sqrtPriceX96` for "1 CAP = 1 USDC" is `2^96 * 1e6` when USDC is `currency0` and `2^96 / 1e6` when it is `currency1` (18 vs 6 decimals). We had to test both orders separately, and in the deploy test we moved the deployer nonce so that `CAP` was created on each side of USDC. A note in the docs about decimals and both orders, with a worked example, would help new integrators.
4. **Seeding liquidity without periphery.** For a hackathon we only needed to add one position from a script. We used `PoolModifyLiquidityTest` and `test/utils/LiquidityAmounts.sol` from v4-core, because they compile with no extra dependencies. These are test utilities, so a minimal and supported "add liquidity from a Foundry script" path would be welcome. One surprise: `PoolModifyLiquidityTest` refunds any ETH it holds to the caller. On a Sepolia fork its fresh address already held some ETH, so our deploy test (a contract without `receive()`) failed with `NativeTransferFailed` until we added `receive()`.
5. **No on-chain quote in core.** To bound slippage we compute the expected output from `slot0`. A spot price check is enough for a testnet demo, but it can be manipulated within a block on mainnet. A pointer in the docs to the recommended pattern (TWAP hook, oracle, or quoter simulation) for contracts that swap on their own schedule would help.

## Environment notes (not v4 bugs, but they cost us time)

- The public Sepolia RPC we used has no archive state, so fork tests must fork at the head, not at a fixed block. We fork at the head minus 5 blocks to avoid "block not found" from load-balanced nodes.
- Sepolia now charges far more gas to create state than Foundry's local `cancun` simulation. Our vault deployment used 33.9M gas on-chain. `forge script` with local simulation set too low a gas limit, and the first transaction ran out of gas. `--skip-simulation --slow` fixed it, because then the node estimates each limit.
