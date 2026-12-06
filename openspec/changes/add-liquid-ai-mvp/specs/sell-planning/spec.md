# Spec Delta

## Purpose

Decides how much spare capacity to offer each epoch and at what price. The agent forecasts owner demand and prices perishable units so that more of them sell before they expire. The vault enforces the limits.

## ADDED Requirements

### Requirement: Owner demand forecast
The agent SHALL forecast each owner's units for the next epoch from that owner's usage in recent epochs. It SHALL use a high quantile (default P90) rather than the mean, so that owner misses stay rare.

#### Scenario: Forecast from history
- **WHEN** an owner used 8, 10, 12, 9 and 30 units in the last five epochs
- **THEN** the forecast for the next epoch is at least the P90 of that history, not the mean of 13.8

#### Scenario: New owner without history
- **WHEN** an owner has no usage history
- **THEN** the forecast equals that owner's full allowance

### Requirement: Reserve proposal
The agent SHALL propose a reserve equal to the larger of the sum of owner forecasts and the policy minimum reserve, capped at epoch capacity. The sellable units SHALL equal capacity minus that reserve.

#### Scenario: Forecast below policy minimum
- **WHEN** capacity is 100, the minimum reserve is 40%, and the sum of forecasts is 25
- **THEN** the agent opens the window with reserve 40 and sellable 60

#### Scenario: Forecast above capacity
- **WHEN** the sum of forecasts is 130 and capacity is 100
- **THEN** the agent opens the window with reserve 100 and sellable 0

### Requirement: Decaying price
The agent SHALL quote a price per unit that starts at a discount to the provider list price and falls toward the floor as the epoch reset approaches. The quote SHALL never be below the floor.

#### Scenario: Price near reset
- **WHEN** 95% of the epoch has passed
- **THEN** the quote is lower than the quote at the start of the epoch and not lower than the floor

### Requirement: Rejected proposals are logged
When the vault rejects a window proposed by the agent, the agent SHALL log the revert reason and retry once with a reserve that satisfies the policy. It SHALL NOT retry with a price below the floor.

#### Scenario: Agent recovers from OverReserve
- **WHEN** a proposed window reverts with `OverReserve`
- **THEN** the agent records the rejection, and opens a window with the policy minimum reserve in the same epoch

### Requirement: Planning outcomes are measured
For each epoch the agent SHALL record forecast versus actual owner units, sell-through (sold divided by sellable) and owner misses. These records SHALL allow the planning rules to be judged against a no-sale baseline.

#### Scenario: Compare with the baseline
- **WHEN** an epoch ends
- **THEN** the record shows the units that expired under Liquid AI and the units that would have expired with no sales
