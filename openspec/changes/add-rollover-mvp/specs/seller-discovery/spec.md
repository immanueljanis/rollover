# Spec Delta

## Purpose

Publishes each vault as a named seller on ENS, so that buyer agents find the endpoint, vault and terms from a name instead of hard-coded values. The agents also get ENS names as their identity.

## ADDED Requirements

### Requirement: Vault has an ENS name
Each vault SHALL have an ENS name on Sepolia under the project's parent name. The name's address record SHALL resolve to the vault contract.

#### Scenario: Resolve vault address
- **WHEN** a client resolves the vault's ENS name
- **THEN** it gets the vault contract address on Sepolia

### Requirement: Vault terms are published as text records
The vault's ENS name SHALL carry text records for the sales endpoint URL, the share token address, the capacity source, the epoch length and the price floor. Buyers SHALL be able to start trading from these records alone.

#### Scenario: Buyer reads terms
- **WHEN** a buyer agent reads the vault name's text records
- **THEN** it obtains the endpoint URL, share token, capacity source, epoch length and floor, without any value compiled into the buyer

### Requirement: Records match on-chain state
The published floor and epoch length SHALL equal the vault's on-chain policy. A policy change SHALL be followed by a record update before the change takes effect.

#### Scenario: Floor change propagates
- **WHEN** the policy admin schedules a new floor for the next epoch
- **THEN** the floor text record shows the new value before that epoch starts

### Requirement: Agents have ENS names
The planning agent and each buyer agent SHALL have an ENS subname under the project's parent name that resolves to the address it signs with.

#### Scenario: Identify a buyer in sale events
- **WHEN** the dashboard shows a `SaleSettled` event
- **THEN** it shows the buyer's ENS name through reverse resolution, falling back to the address when no name exists

### Requirement: Market records are computed from the vault
The parent name SHALL resolve through a resolver that computes the vault name's `rollover.price`, `rollover.sellable`, `rollover.floor` and `rollover.rate` records from the vault at the resolving block, and forwards every other record to the resolver that holds the written records. Nobody SHALL write these four records.

#### Scenario: Live price
- **WHEN** a client resolves `rollover.price` of the vault name twice within one epoch
- **THEN** each value equals the vault window's decaying price at that block, and the second is not higher than the first

### Requirement: Each epoch has a name
For every epoch N, `N.<vault name>` SHALL resolve to the vault and serve that epoch's window as text records: price, capacity, reserve, sellable, sold, floor and opened state. No subname SHALL need to be registered.

#### Scenario: Epoch receipt
- **WHEN** a client resolves `rollover.sold` of the current epoch's name
- **THEN** it gets the units the vault has settled for that window

### Requirement: Buyers check quotes against the name
A buyer agent SHALL read `rollover.price` of the quote's epoch name before it signs a payment, and SHALL refuse a quote above that price.

#### Scenario: Overpriced quote
- **WHEN** the gateway quotes more than the epoch name's on-chain price on two reads
- **THEN** the buyer does not sign, logs the refusal, and counts it in its report

### Requirement: ENSIP-26 agent records
The vault name SHALL carry the ENSIP-26 `agent-context` record, which says how to buy and which records to check, and an `agent-endpoint[x402]` record with the paid endpoint.

#### Scenario: Agent discovery
- **WHEN** an ENSIP-26 aware agent reads the vault name
- **THEN** it finds the paid endpoint and the instructions without any Rollover-specific code
