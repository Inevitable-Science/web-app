import * as Sentry from "@sentry/nextjs";
import { TokenResponse, TokenResponseZ } from "../types/AnalyticTypes";

export const fetchTokenData = async (
  tokenName: string | null
): Promise<TokenResponse | null> => {
  if (!tokenName) return null; // not every project has a token

  try {

    const response = await fetch(
      `${process.env.NEXT_PUBLIC_CORE_API_URL}/analytics/token/${tokenName}`,
      { next: { revalidate: 900 } }
    );

    if (response.status === 404) {
      console.warn("No token data found");
      return null;
    }
    if (!response.ok) throw new Error("Failed to fetch token data");

    const data = await response.json();
    return TokenResponseZ.parse(data);
  } catch (err) {
    Sentry.captureException(err);
    console.error(err);
    return null;
  }
};
