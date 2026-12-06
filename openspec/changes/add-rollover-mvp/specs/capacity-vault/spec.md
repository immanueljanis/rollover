# Spec Delta

## Purpose

Lets owners of perishable AI capacity pool their capacity token in one vault. In return they receive a liquid share token whose value tracks the pooled capacity plus compounded sales revenue.

## ADDED Requirements

### Requirement: Deposit mints shares
The vault SHALL accept deposits of the capacity token. For each deposit it SHALL mint `rCAP` shares to the depositor at the current exchange rate (total capacity token held divided by total shares).

#### Scenario: First deposit
- **WHEN** an owner deposits 10 CAP into an empty vault
- **THEN** the owner receives `rCAP` shares and the vault's total assets equal 10 CAP

#### Scenario: Deposit after the rate has risen
- **WHEN** the exchange rate is 1.1 CAP per share and an owner deposits 11 CAP
- **THEN** the owner receives 10 shares, within rounding in the vault's favor

### Requirement: Redeem returns capacity token
The vault SHALL burn shares on redemption. It SHALL return the matching amount of capacity token at the current exchange rate, at any time, without approval from the agent role.

#### Scenario: Owner exits
- **WHEN** an owner redeems all their shares
- **THEN** the owner receives their pro-rata capacity token, and their owner allowance for later epochs becomes zero

### Requirement: Owner policy bounds selling
The vault SHALL store a policy with a minimum reserve in basis points of epoch capacity and a price floor per capacity unit in USDC. Only the policy admin MAY change the policy. A change SHALL apply from the first later epoch that has no open window, so an open window never changes its rules.

#### Scenario: Policy change takes effect next epoch
- **WHEN** the policy admin raises the minimum reserve during epoch 5, before the window for epoch 6 opens
- **THEN** windows for epoch 5 keep the old minimum, and windows for epoch 6 use the new minimum

#### Scenario: Policy change after the next window opened
- **WHEN** the policy admin changes the policy during epoch 5, after the window for epoch 6 is already open
- **THEN** epoch 6 keeps the old policy, and the change applies from epoch 7

#### Scenario: Non-admin cannot change the policy
- **WHEN** any address other than the policy admin calls the policy update
- **THEN** the call reverts and the policy is unchanged

### Requirement: Agent role cannot move assets
The agent role SHALL only open sell windows, settle sales and trigger compounding. No function SHALL let the agent role transfer the vault's capacity token or USDC to any address other than the swap path used for compounding.

#### Scenario: Agent tries to withdraw revenue
- **WHEN** the agent role calls any function that would send vault USDC to the agent's address
- **THEN** the call reverts and the vault balance is unchanged

### Requirement: Epoch capacity is derived from holdings
The vault SHALL report the capacity of an epoch as its capacity token balance multiplied by the units per token per epoch. This value SHALL be fixed when that epoch's window opens.

#### Scenario: Capacity snapshot
- **WHEN** the vault holds 10 CAP, units per token per epoch is 10, and a window opens for epoch 7
- **THEN** epoch 7 capacity is 100 units, even if a deposit arrives later in epoch 7
