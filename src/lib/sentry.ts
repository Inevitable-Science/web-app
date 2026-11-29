import * as Sentry from "@sentry/nextjs";
import type { TransactionReceipt } from "viem";

/**
 * Thrown after a reverted tx has already been reported via captureRevertedTx,
 * so the caller's flow stops. Dropped in beforeSend to avoid double-reporting.
 */
export class RevertedTxError extends Error {
  constructor(action: string) {
    super(`Transaction reverted: ${action}`);
    this.name = "RevertedTxError";
  }
}

/**
 * Report a transaction that was mined but reverted onchain. These don't throw,
 * so they never reach a catch block / captureException.
 */
export function captureRevertedTx(
  action: string,
  receipt: Pick<TransactionReceipt, "transactionHash" | "blockNumber" | "from" | "to">,
  chainId?: number
) {
  Sentry.captureMessage(`Transaction reverted: ${action}`, {
    level: "error",
    tags: { tx_action: action, chain_id: chainId },
    extra: {
      txHash: receipt.transactionHash,
      blockNumber: receipt.blockNumber?.toString(),
      from: receipt.from,
      to: receipt.to,
    },
  });
}
