// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { RevertedTxError } from "@/lib/sentry";

Sentry.init({
  dsn: "https://25b0a349afe4687be504f712a8bf520c@o4510691679731712.ingest.de.sentry.io/4510940940337232",

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: 1,
  // Enable logs to be sent to Sentry
  enableLogs: true,
  enabled: process.env.NODE_ENV === "production",

  // Enable sending user PII (Personally Identifiable Information)
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: true,

  // Wallet flows capture every failed tx; drop the ones where the user just
  // declined the request in their wallet.
  ignoreErrors: [/User rejected/i, /User denied/i, /rejected the request/i],

  // Reverted txs are already reported by captureRevertedTx.
  beforeSend(event, hint) {
    if (hint.originalException instanceof RevertedTxError) return null;
    return event;
  },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
