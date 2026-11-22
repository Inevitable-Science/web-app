import { captureRevertedTx } from "@/lib/sentry";
import * as Sentry from "@sentry/nextjs";
import { useState } from "react";
import { ConnectKitButton } from "connectkit";
import { parseUnits } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { jbContractAddress, jbMultiTerminalAbi, JB_TOKEN_DECIMALS } from "@bananapus/nana-sdk-core";
import {
  JBChainId,
  useJBContractContext,
  useJBTokenContext,
  useSuckersUserTokenBalance,
} from "@bananapus/nana-sdk-react";
import { ButtonWithWallet } from "@/components/ButtonWithWallet";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { TOASTS } from "@/lib/toastMessages";
import { formatSeconds } from "@/lib/utils";
import { useCashOutDelay } from "@/hooks/useCashOutDelay";
import { useProjectBaseToken } from "@/hooks/useProjectBaseToken";
import { useRevnetDataStore } from "@/store/RevnetDataContext";
import { primaryPayButtonClass } from "../payTab/PayActionButton";
import { useTransactionCardStore } from "../TransactionCardStore";


export function WithdrawActionButton({
  minTokensReturned,
  disabled,
}: {
  minTokensReturned: bigint | undefined;
  disabled?: boolean;
}) {
  const { 
    peerChainId: activeChainId,
    projectId: activeProjectId
  } = useRevnetDataStore((state) => state.selectedSucker);
  const withdrawAmountString = useTransactionCardStore(
    (state) => state.withdrawAmount
  );
  const [isLoading, setIsLoading] = useState(false);

  const { token } = useJBTokenContext();
  const { version } = useJBContractContext();
  const { checkLockNow } = useCashOutDelay();

  // Token to reclaim on the selected chain
  const baseToken = useProjectBaseToken();
  const receiveTokenAddress = baseToken.tokenMap[activeChainId].token;

  const {  data: balances } = useSuckersUserTokenBalance();
  const tokenBalance =
    balances?.find((token) => token.chainId === activeChainId)
      ?.balance?.value ?? 0n;

  const publicClient = usePublicClient({ chainId: activeChainId });
  const { address, isConnected, chainId } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const { toast } = useToast();


  const projectTokenDecimals = token?.data?.decimals || JB_TOKEN_DECIMALS;
  const withdrawAmount = parseUnits(withdrawAmountString, projectTokenDecimals);
  const insufficientFunds = withdrawAmount > tokenBalance;

  const handleWithdraw = async () => {
    if (
      !address ||
      !publicClient ||
      !minTokensReturned ||
      !withdrawAmount ||
      !receiveTokenAddress ||
      insufficientFunds
    ) {
      toast(TOASTS.withdraw.error.prepareFailed);
      return;
    }

    try {
      setIsLoading(true);

      // Re-read the lock onchain right before signing.
      const { isLocked, secondsUntilUnlock } = await checkLockNow();

      if (isLocked) {
        setIsLoading(false);
        toast(TOASTS.withdraw.error.cashoutsLocked(formatSeconds(secondsUntilUnlock)));
        return;
      }

      const args = [
        address,                      // holder
        activeProjectId,              // projectId
        withdrawAmount,               // cashOutCount
        receiveTokenAddress,          // token to reclaim
        minTokensReturned,            // min tokens reclaimed
        address,                      // beneficiary
        '0x0',                        // metadata
      ] as const;

      const txHash = await writeContractAsync({
        abi: jbMultiTerminalAbi,
        functionName: "cashOutTokensOf",
        chainId: activeChainId,
        address: jbContractAddress[version].JBMultiTerminal[activeChainId],
        args
      });

      const txReceipt = await publicClient.waitForTransactionReceipt({ hash: txHash });

      if (txReceipt.status === "reverted") {
        captureRevertedTx("withdraw", txReceipt, activeChainId);
        toast(TOASTS.withdraw.error.transactionReverted);
        return;
      };

      toast(TOASTS.withdraw.success.withdrawn);

    } catch (err) {
      // user rejections are filtered out in instrumentation-client.ts
      Sentry.captureException(err);
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isConnected) {
    return (
      <ConnectKitButton.Custom>
        {({ isConnecting, show }) => (
          <Button
            onClick={show}
            loading={isConnecting}
            className={primaryPayButtonClass}
          >
            {isConnecting ? "Connecting..." : "Connect Wallet"}
          </Button>
        )}
      </ConnectKitButton.Custom>
    );
  }

  if (insufficientFunds)
    return (
      <Button className={primaryPayButtonClass} disabled>
        Insufficient Funds
      </Button>
    );

  return (
    <ButtonWithWallet
      targetChainId={activeChainId as JBChainId | undefined}
      disabled={
        disabled ||
        !minTokensReturned ||
        (!withdrawAmount && chainId === activeChainId)
      }
      loading={isLoading}
      onClick={handleWithdraw}
      className={`shimmer ${primaryPayButtonClass}`}
    >
      {isLoading ? "Processing..." : "Withdraw"}
    </ButtonWithWallet>
  );
}
