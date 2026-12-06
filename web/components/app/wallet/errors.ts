import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";

export function isUserRejection(error: unknown): boolean {
  if (error instanceof BaseError) return error.walk((e) => e instanceof UserRejectedRequestError) instanceof UserRejectedRequestError;
  return typeof error === "object" && error !== null && "code" in error && error.code === 4001;
}

export function walletErrorMessage(error: unknown): string {
  if (isUserRejection(error)) return "You rejected the request in your wallet.";
  if (error instanceof BaseError) {
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) return `Reverted: ${revert.data?.errorName ?? revert.reason ?? "unknown reason"}`;
    return error.shortMessage;
  }
  return error instanceof Error ? error.message : String(error);
}
