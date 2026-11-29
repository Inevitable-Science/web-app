"use client";
import { captureRevertedTx } from "@/lib/sentry";
import * as Sentry from "@sentry/nextjs";
import { ButtonWithWallet } from "@/components/ButtonWithWallet";
import { EthereumAddress } from "@/components/EthereumAddress";
import { useToast } from "@/components/ui/use-toast";
import { useAutoIssuances } from "@/hooks/useAutoIssuances";
import { formatDate, formatNumber } from "@/lib/utils";
import {
  formatUnits,
  JB_CHAINS,
  JBChainId,
  revDeployerAbi,
  revDeployerV5Abi,
  RevnetCoreContracts,
  revOwnerAbi,
  SuckerPair,
} from "@bananapus/nana-sdk-core";
import { useJBChainId, useJBContractContext } from "@bananapus/nana-sdk-react";
import { useEffect, useState } from "react";
import { Address } from "viem";
import {
  useAccount,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";

export function AutoIssuanceTable({
  selectedSucker,
}: {
  selectedSucker: SuckerPair | undefined;
}) {
  const [isPending, setIsPending] = useState(false);
  const [hash, setHash] = useState<`0x${string}` | undefined>();

  const suckerChainId = selectedSucker?.peerChainId;
  const autoIssuance = useAutoIssuances(suckerChainId);
  const chainId = useJBChainId();

  const { toast } = useToast();
  const { version, contractAddress } = useJBContractContext();
  const { writeContractAsync } = useWriteContract();
  const {
    data: receipt,
    isLoading,
    isSuccess,
    isError,
  } = useWaitForTransactionReceipt({
    hash,
  });
  const { address: userAddress } = useAccount();

  const userIsBeneficiary =
    autoIssuance?.some(
      (i) => i.beneficiary.toLowerCase() === userAddress?.toLowerCase()
    ) ?? false;

  useEffect(() => {
    // wagmi treats a mined-but-reverted tx as success
    if (isSuccess && receipt?.status === "reverted") {
      captureRevertedTx("auto-issuance", receipt, suckerChainId);
      toast({
        title: "Failed To Distribute",
        description: "Transaction reverted. Couldn't distribute auto issuance.",
      });
    } else if (isSuccess) {
      toast({
        title: "Successfully Distributed",
        description: "Successfully distributed auto issuances.",
      });
    } else if (isError) {
      toast({
        title: "Failed To Distribute",
        description: "Couldn't distribute auto issuance.",
      });
    }
  }, [isLoading, isSuccess]);

  const distributeSplit = async (stageId: bigint, beneficiary: Address) => {
    try {
      if (!userAddress || !suckerChainId) return;
      setIsPending(true);

      // v6 INTEGRATION
      const hash = await writeContractAsync({
        abi: version === 6
              ? revOwnerAbi
              : revDeployerV5Abi,
        functionName: "autoIssueFor",
        address: version === 6 
              ? contractAddress(RevnetCoreContracts.REVOwner)
              : contractAddress(RevnetCoreContracts.REVDeployer),
        chainId: suckerChainId,
        args: [BigInt(selectedSucker.projectId), stageId, beneficiary],
      });

      setHash(hash);
    } catch (err) {
      Sentry.captureException(err);
      console.error(err);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      <h3 className="mt-4 text-lg">Auto Issuance</h3>
      <div className="gridContainer my-2 gap-1 text-sm sm:gap-0">
        <p>Stage</p>
        <p>Beneficiary</p>
        <p className="tokenAmountItem">Token Amount</p>
        <p>Unlocks</p>
        <p className="statusItem">Status</p>
      </div>
      <div className="background-color rounded p-3">
        {!autoIssuance ? (
          <div className="gridContainer border-grey-450 border-b py-3 text-sm opacity-40">
            <div className="activeSkeleton h-[22px] w-[22px] rounded-sm" />
            <div className="activeSkeleton h-[22px] w-[64px] rounded-sm sm:w-[94px]" />
            <div className="activeSkeleton tokenAmountItem h-[22px] w-[64px] rounded-sm" />
            <div className="activeSkeleton h-[22px] w-[64px] rounded-sm" />
            <div className="activeSkeleton statusItem h-[22px] w-[64px] rounded-sm" />
          </div>
        ) : autoIssuance.length > 0 ? (
          autoIssuance?.map((issuance) => {
            const releaseDateMs = (issuance.startsAt ?? 0) * 1000;
            const releaseDate = new Date(releaseDateMs);
            const canRelease =
              new Date().getTime() / 1000 > Number(issuance.startsAt);

            return (
              <div
                key={issuance.id}
                className="gridContainer border-grey-450 items-center border-b py-3 text-sm"
              >
                <p>{issuance.stage}</p>
                <EthereumAddress
                  address={issuance.beneficiary as Address}
                  chain={JB_CHAINS[chainId as JBChainId].chain}
                  className="w-fit"
                  withEnsName
                  short
                />
                <p className="tokenAmountItem">
                  {formatNumber(formatUnits(issuance.count, 18))}
                </p>
                <p>{formatDate(releaseDate, true)}</p>

                <div className="statusItem">
                  {issuance.distributed ? (
                    <p className="bg-gunmetal h-fit w-fit rounded-full px-2 py-1 text-xs uppercase">
                      Distributed
                    </p>
                  ) : canRelease ? (
                    userIsBeneficiary ? (
                      <ButtonWithWallet
                        loading={isPending || isLoading}
                        targetChainId={suckerChainId}
                        onClick={() =>
                          distributeSplit(
                            issuance.stageId,
                            issuance.beneficiary as Address
                          )
                        }
                        variant={"accent"}
                        className="h-[32px]"
                      >
                        Distribute
                      </ButtonWithWallet>
                    ) : (
                      <p className="bg-gunmetal h-fit w-fit rounded-full px-2 py-1 text-xs uppercase">
                        Unlocked
                      </p>
                    )
                  ) : (
                    <p className="bg-gunmetal h-fit w-fit rounded-full px-2 py-1 text-xs uppercase">
                      Locked
                    </p>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="flex h-[49px] items-center justify-center">
            <p className="text-muted-foreground text-sm">
              No Auto Issuances Set
            </p>
          </div>
        )}
      </div>

      <style>{`
      .gridContainer {
        display: grid;
        grid-template-columns: 1fr 2.5fr 2fr 2fr 2fr;
      }
      
      @media (min-width:1024px) and (max-width:1140px) {
        .statusItem {
          display: none;
        }

        .gridContainer {
          display: grid;
          grid-template-columns: 1fr 2.5fr 2fr 2fr;
        }
      }

      @media (min-width:768px) and (max-width:930px) {
        .statusItem {
          display: none;
        }

        .gridContainer {
          display: grid;
          grid-template-columns: 1fr 2.5fr 2fr 2fr;
        }
      }

      @media (max-width:590px) {
        .statusItem {
          display: none;
        }

        .gridContainer {
          display: grid;
          grid-template-columns: 1fr 2.5fr 2fr 2fr;
        }
      }

      @media (max-width:470px) {
        .tokenAmountItem {
          display: none;
        }

        .gridContainer {
          display: grid;
          grid-template-columns: 1fr 2.5fr 2fr;
        }
      }
      `}</style>
    </>
  );
}
