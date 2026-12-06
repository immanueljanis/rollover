/**
 * Wire formats shared by the gateway, the buyer agents, the owner simulators and the dashboard. The 402 quote
 * follows the x402 shape (design D3); settlement is Rollover's own, through the vault.
 */
export type Address = `0x${string}`;
export type Hex = `0x${string}`;

export const SEPOLIA_CHAIN_ID = 11_155_111;
export const NETWORK = `eip155:${SEPOLIA_CHAIN_ID}` as const;

/** Header that carries a buyer's payment, base64 JSON of `Payment`. */
export const PAYMENT_HEADER = "x-payment";
/** Header that carries an owner's `address:timestamp:signature`. */
export const OWNER_AUTH_HEADER = "x-owner-auth";
/** Owner signatures older than this many seconds are refused, which bounds replay of a leaked header. */
export const OWNER_AUTH_MAX_AGE = 300;

/** What a buyer must pay for one unit, returned with HTTP 402. */
export interface Quote {
  readonly scheme: "rollover-eip3009";
  readonly network: typeof NETWORK;
  readonly asset: Address;
  readonly payTo: Address;
  readonly epoch: number;
  readonly units: 1;
  readonly pricePerUnit: number;
  readonly expiresAt: number;
}

/** An EIP-3009 `ReceiveWithAuthorization` signed by the buyer, paying the vault. */
export interface Authorization {
  readonly from: Address;
  readonly to: Address;
  readonly value: string;
  readonly validAfter: string;
  readonly validBefore: string;
  readonly nonce: Hex;
}

export interface Payment {
  readonly epoch: number;
  readonly authorization: Authorization;
  readonly signature: Hex;
}

/** EIP-712 types of USDC's `receiveWithAuthorization` (FiatToken v2, domain name "USDC", version "2"). */
export const RECEIVE_WITH_AUTHORIZATION_TYPES = {
  ReceiveWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

export function usdcDomain(usdc: Address) {
  return { name: "USDC", version: "2", chainId: SEPOLIA_CHAIN_ID, verifyingContract: usdc } as const;
}

export function encodePayment(payment: Payment): string {
  return Buffer.from(JSON.stringify(payment)).toString("base64");
}

/** Parses a payment header; returns `undefined` for anything malformed so the caller answers with a fresh quote. */
export function decodePayment(header: string): Payment | undefined {
  try {
    const payment = JSON.parse(Buffer.from(header, "base64").toString("utf8")) as Payment;
    const auth = payment.authorization;
    const fields = [auth.from, auth.to, auth.value, auth.validAfter, auth.validBefore, auth.nonce, payment.signature];
    return Number.isSafeInteger(payment.epoch) && fields.every((field) => typeof field === "string")
      ? payment
      : undefined;
  } catch {
    return undefined;
  }
}

/** The message an owner signs with `personal_sign` to prove the address behind a request. */
export function ownerAuthMessage(timestamp: number): string {
  return `rollover-owner:${timestamp}`;
}

/** The message a capacity holder signs once; the signature is their provider API key. */
export const PROVIDER_KEY_MESSAGE = "rollover-provider-key";

/** Minimal ERC-20 plus the USDC reads the gateway needs. */
export const tokenAbi = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "account", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "spender", type: "address" }, { name: "value", type: "uint256" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "mint", stateMutability: "nonpayable", inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }], outputs: [] },
  { type: "function", name: "authorizationState", stateMutability: "view", inputs: [{ name: "authorizer", type: "address" }, { name: "nonce", type: "bytes32" }], outputs: [{ type: "bool" }] },
] as const;
