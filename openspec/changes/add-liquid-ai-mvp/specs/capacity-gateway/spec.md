# Spec Delta

## Purpose

Simulates a provider of perishable AI capacity, modeled on daily-reset credit such as Venice DIEM. Holding the capacity token grants a fixed number of inference requests per epoch, and unused requests expire at each reset.

## ADDED Requirements

### Requirement: Quota follows token balance
The provider SHALL grant each holder a quota per epoch equal to the holder's capacity token balance at the start of the epoch, multiplied by the units per token per epoch. One unit SHALL be one chat completion request with a bounded output length.

#### Scenario: Holder quota
- **WHEN** an address holds 10 CAP at the start of an epoch and units per token per epoch is 10
- **THEN** that address can make 100 requests in the epoch

### Requirement: Unused quota expires at reset
The provider SHALL reset every holder's used count at each epoch boundary. It SHALL NOT carry unused units into the next epoch.

#### Scenario: Expiry
- **WHEN** a holder uses 60 of 100 units in epoch 7
- **THEN** in epoch 8 the holder again has 100 units, and the 40 unused units from epoch 7 are recorded as expired

### Requirement: Over-quota requests are refused
The provider SHALL refuse a request from a holder that has no units left in the current epoch. It SHALL answer with HTTP 429 and the time until the next reset.

#### Scenario: Quota exhausted
- **WHEN** a holder with 0 units left sends a request
- **THEN** the provider returns HTTP 429 with the seconds until the next epoch

### Requirement: OpenAI-compatible interface
The provider SHALL expose an OpenAI-compatible chat completions endpoint. It SHALL authenticate holders with a key bound to their address.

#### Scenario: Standard client call
- **WHEN** a client sends a valid chat completions request with a holder key
- **THEN** the provider returns a standard chat completion response and decrements that holder's units by one

### Requirement: Published list price
The provider SHALL publish a list price per unit in USDC. Buyers and the dashboard SHALL be able to read it, so that sale prices can be compared with the provider's own price.

#### Scenario: Read list price
- **WHEN** a client requests the provider's pricing
- **THEN** the response contains the list price per unit and the epoch length
