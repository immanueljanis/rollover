# Spec Delta

## Purpose

Makes the owners' selling rules binding on-chain. Each epoch the agent proposes how much spare capacity to sell. The vault refuses any window or sale that would eat into the owners' reserve or go below their price floor.

## ADDED Requirements

### Requirement: One window per epoch
The agent role SHALL open at most one sell window per epoch, for the current or the next epoch only. A window SHALL record the reserve, the sellable units and the start price.

#### Scenario: Second window for the same epoch
- **WHEN** a window for epoch 7 exists and the agent opens another window for epoch 7
- **THEN** the call reverts with `WindowExists`

#### Scenario: Window for a past epoch
- **WHEN** the agent opens a window for an epoch that has already ended
- **THEN** the call reverts with `EpochClosed`

### Requirement: Window cannot sell into the reserve
The vault SHALL reject a window whose reserve is below the policy minimum reserve, or whose sellable units exceed epoch capacity minus the reserve.

#### Scenario: Over-reserve window is rejected
- **WHEN** epoch capacity is 100 units, the minimum reserve is 40%, and the agent opens a window with reserve 30 and sellable 70
- **THEN** the call reverts with `OverReserve`

#### Scenario: Valid window is accepted
- **WHEN** epoch capacity is 100 units, the minimum reserve is 40%, and the agent opens a window with reserve 55 and sellable 45
- **THEN** the window is stored and a `WindowOpened` event carries epoch, capacity, reserve, sellable and start price

### Requirement: Prices cannot go below the floor
The vault SHALL reject a window whose start price per unit is below the policy floor. It SHALL also reject any sale whose payment divided by its units is below the floor.

#### Scenario: Below-floor window
- **WHEN** the floor is 0.005 USDC per unit and the agent opens a window with start price 0.004
- **THEN** the call reverts with `BelowFloor`

#### Scenario: Below-floor sale
- **WHEN** the floor is 0.005 USDC per unit and a sale of 2 units carries a payment of 0.008 USDC
- **THEN** the settlement reverts with `BelowFloor` and no USDC moves

### Requirement: Sales settle into the vault and count against the window
Each sale SHALL settle a buyer-signed USDC authorization whose recipient is the vault, through the vault itself. Each sale SHALL add its units to the epoch's sold count. The vault SHALL reject a sale that would push sold units above sellable units.

#### Scenario: Sale within the window
- **WHEN** a window has 45 sellable units, 44 are sold, and a valid 1-unit sale at or above the floor settles
- **THEN** the vault receives the USDC, sold becomes 45, and a `SaleSettled` event carries buyer, units and amount

#### Scenario: Window sold out
- **WHEN** a window has 45 sellable units, 45 are sold, and another sale settles
- **THEN** the call reverts with `WindowSoldOut` and the buyer's USDC does not move

#### Scenario: Authorization paying someone else
- **WHEN** a sale carries an authorization whose recipient is not the vault
- **THEN** the settlement reverts and no units are counted

### Requirement: Batch settlement
The vault SHALL accept a batch of sales in one call. It SHALL apply the same checks to each sale in order, and the whole batch SHALL revert if any sale fails.

#### Scenario: One bad sale in a batch
- **WHEN** a batch of 5 sales contains one below-floor sale
- **THEN** the whole batch reverts and the sold count is unchanged
