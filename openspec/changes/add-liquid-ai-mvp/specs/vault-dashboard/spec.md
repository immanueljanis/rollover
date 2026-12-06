# Spec Delta

## Purpose

Gives owners and judges one read-only page that proves the mechanism works: where each epoch's capacity went, how the share exchange rate moved, and which agent actions the vault rejected.

## ADDED Requirements

### Requirement: Capacity breakdown per epoch
The dashboard SHALL show, for each recent epoch, capacity split into owner use, units sold and units expired. It SHALL also show the share that would have expired with no sales.

#### Scenario: Finished epoch
- **WHEN** an epoch ends with capacity 100, owner use 50 and 40 units sold
- **THEN** the bar shows 50 owner, 40 sold and 10 expired, next to a baseline of 50 expired

### Requirement: Exchange rate history
The dashboard SHALL plot the `lqCAP` exchange rate after each compound. It SHALL show the change since the first deposit.

#### Scenario: Rate after compounds
- **WHEN** three compounds have raised the rate from 1.000 to 1.031
- **THEN** the chart shows three steps and a change of +3.1%

### Requirement: Live price curve
The dashboard SHALL show the current epoch's quote curve from start price to floor, a marker for the current time, and the provider list price for comparison.

#### Scenario: Mid-epoch view
- **WHEN** half of the epoch has passed
- **THEN** the marker sits at the midpoint, and the shown quote equals the gateway's current quote

### Requirement: Rejected actions log
The dashboard SHALL list every agent transaction that the vault reverted, with the revert reason and a link to the transaction on a Sepolia block explorer.

#### Scenario: OverReserve appears
- **WHEN** the agent's window transaction reverts with `OverReserve`
- **THEN** the log shows the reason, the epoch and a working explorer link

### Requirement: Owner safety indicator
The dashboard SHALL show the total count of owner misses across all epochs.

#### Scenario: No misses
- **WHEN** no owner request inside allowance was ever refused
- **THEN** the indicator shows 0 owner misses
