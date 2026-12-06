# Spec Delta

## Purpose

Turns sales revenue into yield for share holders. USDC earned by the vault buys more capacity token, so each `lqCAP` share is backed by more capacity over time. This mirrors how a liquid staking token's exchange rate rises.

## ADDED Requirements

### Requirement: Compound swaps revenue into capacity token
On a compound call, the vault SHALL swap its USDC balance, minus the protocol fee, to capacity token through the configured Uniswap v4 pool. It SHALL keep the received capacity token as vault assets.

#### Scenario: Compound after sales
- **WHEN** the vault holds 2.80 USDC of revenue, the protocol fee is 10%, and compound is called
- **THEN** 0.28 USDC goes to the fee recipient, 2.52 USDC is swapped to CAP, and total assets rise by the CAP received

### Requirement: Exchange rate rises with compounding
After a compound that receives a non-zero amount of capacity token, the vault SHALL report a higher capacity token per share than before, as long as no deposit or redemption happens in between.

#### Scenario: Rate increase
- **WHEN** the rate is 1.000 CAP per share and compound adds 2% to total assets
- **THEN** the rate reads 1.020 CAP per share, within rounding

### Requirement: Swap slippage is bounded
The vault SHALL revert a compound whose received amount is below the caller's minimum. It SHALL also revert when the execution price is worse than the pool price at call time by more than the configured maximum slippage.

#### Scenario: Excess slippage
- **WHEN** the maximum slippage is 1% and the swap would fill 3% worse than the pool price
- **THEN** the compound reverts with `SlippageExceeded` and the USDC stays in the vault

### Requirement: Protocol fee is capped
The protocol fee SHALL be a fixed share of revenue, at most 10% (1000 basis points). It SHALL be taken only from sales revenue, never from deposited capacity token.

#### Scenario: Fee above cap
- **WHEN** the admin tries to set a protocol fee of 15%
- **THEN** the call reverts and the fee is unchanged
