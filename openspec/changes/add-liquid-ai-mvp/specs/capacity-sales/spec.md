# Spec Delta

## Purpose

Serves the vault's capacity to two kinds of callers: owners, who use their own share first, and buyer agents, who pay per request for spare capacity. Owners keep priority, and every payment lands in the vault.

## ADDED Requirements

### Requirement: Owner allowance
The gateway SHALL give each owner an allowance per epoch equal to the epoch capacity times the owner's share of total `lqCAP`. Owner requests SHALL be authenticated by a signature from the owner's address and SHALL NOT require payment.

#### Scenario: Owner within allowance
- **WHEN** an owner holds 40% of shares, epoch capacity is 100 units, and the owner has used 10 units
- **THEN** the owner's next request is served at no charge

#### Scenario: Owner beyond allowance
- **WHEN** an owner has used their full allowance for the epoch
- **THEN** the gateway refuses the owner's request with HTTP 429

### Requirement: Payment quote for buyers
A buyer request without payment SHALL receive HTTP 402. The quote SHALL include the current price per unit, the USDC token, the network, the vault as recipient, the epoch and an expiry time.

#### Scenario: Unpaid request
- **WHEN** a buyer sends a chat completions request with no payment header
- **THEN** the gateway returns HTTP 402 with a quote whose recipient is the vault address

### Requirement: Paid buyer request
The gateway SHALL serve a buyer request that carries a valid signed USDC authorization. The authorization SHALL meet the quote and pay the vault. The gateway SHALL settle the payment through the vault's sale settlement and SHALL NOT settle a payment for a request it failed to serve.

#### Scenario: Paid request served
- **WHEN** a buyer retries with a valid authorization for the quoted price
- **THEN** the gateway returns the completion, and the sale settles into the vault

#### Scenario: Upstream failure
- **WHEN** a paid request fails at the provider
- **THEN** the gateway returns an error and does not submit that authorization

#### Scenario: Underpaid authorization
- **WHEN** a buyer's authorization is below the current quote
- **THEN** the gateway returns HTTP 402 with a fresh quote and does not serve the request

### Requirement: Owners keep priority over buyers
The gateway SHALL admit a buyer request only if sold units are below sellable units. After the sale, the units left in the epoch SHALL still cover the unused part of the reserve. An owner request within allowance SHALL be served while any unit remains.

#### Scenario: Reserve held back from buyers
- **WHEN** capacity is 100, reserve is 55, owners have used 20, and sold is 25
- **THEN** a buyer request is admitted, because 54 units remain after the sale and the unused reserve is 35

#### Scenario: Owner demand above reserve stops sales
- **WHEN** owners have used more than the reserve and only enough units remain for owner allowances
- **THEN** new buyer requests receive HTTP 409 "sold out for this epoch", and owner requests keep being served

### Requirement: Usage metrics
The gateway SHALL expose, for each epoch: capacity, reserve, sellable, owner units used, units sold, units expired, revenue and owner misses. An owner miss is an owner request inside allowance that was refused because no units remained.

#### Scenario: Read epoch metrics
- **WHEN** a client requests metrics for a finished epoch
- **THEN** the response contains all listed fields, and expired equals capacity minus owner units used minus units sold
