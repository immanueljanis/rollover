import { isAddress, isHex, recoverMessageAddress, verifyTypedData, type Address, type Hex } from "viem";
import {
  OWNER_AUTH_MAX_AGE,
  PROVIDER_KEY_MESSAGE,
  RECEIVE_WITH_AUTHORIZATION_TYPES,
  ownerAuthMessage,
  usdcDomain,
  type Payment,
} from "@rollover/core";

/**
 * Checks an `address:timestamp:signature` owner header: the signature must be the address's `personal_sign` of
 * `ownerAuthMessage(timestamp)`, made at most `OWNER_AUTH_MAX_AGE` seconds from `now`.
 * Returns the owner, or an error message for a 401.
 */
export async function verifyOwnerAuth(header: string, now: number): Promise<{ owner: Address } | { error: string }> {
  const [address, timestamp, signature] = header.split(":");
  const time = Number(timestamp);
  if (!address || !isAddress(address) || !Number.isSafeInteger(time) || !signature || !isHex(signature)) {
    return { error: "owner auth must be address:timestamp:signature" };
  }
  if (Math.abs(now - time) > OWNER_AUTH_MAX_AGE) return { error: "owner auth expired, sign a fresh timestamp" };
  try {
    const signer = await recoverMessageAddress({ message: ownerAuthMessage(time), signature });
    return signer.toLowerCase() === address.toLowerCase() ? { owner: signer } : { error: "owner signature mismatch" };
  } catch {
    return { error: "owner signature invalid" };
  }
}

/** The holder behind a provider API key, which is the holder's signature of `PROVIDER_KEY_MESSAGE`. */
export async function providerKeyHolder(key: string): Promise<Address | undefined> {
  if (!isHex(key)) return undefined;
  try {
    return await recoverMessageAddress({ message: PROVIDER_KEY_MESSAGE, signature: key });
  } catch {
    return undefined;
  }
}

/** True when the payment's EIP-712 signature was made by `authorization.from` for USDC at `usdc`. */
export async function paymentSignedByPayer(payment: Payment, usdc: Address): Promise<boolean> {
  const auth = payment.authorization;
  if (!isAddress(auth.from) || !isAddress(auth.to) || !isHex(auth.nonce)) return false;
  try {
    return await verifyTypedData({
      address: auth.from,
      domain: usdcDomain(usdc),
      types: RECEIVE_WITH_AUTHORIZATION_TYPES,
      primaryType: "ReceiveWithAuthorization",
      message: {
        from: auth.from,
        to: auth.to,
        value: BigInt(auth.value),
        validAfter: BigInt(auth.validAfter),
        validBefore: BigInt(auth.validBefore),
        nonce: auth.nonce as Hex,
      },
      signature: payment.signature,
    });
  } catch {
    return false;
  }
}
