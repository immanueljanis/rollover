# Spec Delta

## Purpose

Provides demo buyer agents that need inference to finish a task. They show the demand side: they discover vaults through ENS, compare the vault price with the provider list price, and pay per request within a budget.

## ADDED Requirements

### Requirement: Task-driven demand
Each buyer agent SHALL run a task that needs many chat completion requests, for example summarizing a list of documents. Every completion it uses SHALL come from a real model call.

#### Scenario: Task run
- **WHEN** a buyer agent starts a task with 20 documents
- **THEN** it makes one completion request per document and stores the 20 results

### Requirement: Price comparison
Before each purchase, the buyer agent SHALL compare the vault's quote with the provider list price and with its own maximum price. It SHALL buy only when the quote is below both.

#### Scenario: Vault is cheaper
- **WHEN** the list price is 0.010 USDC, the buyer's maximum is 0.009, and the vault quotes 0.007
- **THEN** the buyer signs a payment for 0.007 and sends the request

#### Scenario: Quote above maximum
- **WHEN** the vault quotes above the buyer's maximum price
- **THEN** the buyer does not sign, and records the skip with the quote

### Requirement: Budget limit
The buyer agent SHALL stop buying when its spend in the current run reaches its budget. The budget SHALL be enforced before signing, not after.

#### Scenario: Budget reached
- **WHEN** the buyer has spent its full budget and needs another completion
- **THEN** it signs nothing more and reports the task as partially complete

### Requirement: Spend report
At the end of a run the buyer agent SHALL report requests bought, total paid, and the cost of the same requests at the provider list price.

#### Scenario: Savings report
- **WHEN** a run ends after 20 purchases at 0.007 USDC with a list price of 0.010
- **THEN** the report shows 0.14 USDC paid against 0.20 USDC at list price
