import * as Sentry from "@sentry/nextjs";
import { TreasuryResponse, TreasuryResponseZ } from "../types/AnalyticTypes";

export const fetchTreasuryData = async (
  daoName: string
): Promise<TreasuryResponse | null> => {
  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_CORE_API_URL}/analytics/treasury/${daoName}`,
      { next: { revalidate: 900 } }
    );

    if (response.status === 404) {
      console.warn("No treasury data found");
      return null;
    }
    if (!response.ok) throw new Error("Failed to fetch treasury data");

    const data = await response.json();
    return TreasuryResponseZ.parse(data);
  } catch (err) {
    Sentry.captureException(err);
    console.error(err);
    return null;
  }
};
