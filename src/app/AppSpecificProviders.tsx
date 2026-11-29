"use client";

import { wagmiConfig } from "@/lib/wagmiConfig";
import * as Sentry from "@sentry/nextjs";
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { ConnectKitProvider } from "connectkit";
import * as React from "react";
import { WagmiProvider } from "wagmi";

// Report every failed query/mutation (including wagmi reads) in one place.
const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (err, query) => {
      Sentry.captureException(err, {
        tags: { source: "react-query" },
        extra: { queryKey: query.queryKey },
      });
    },
  }),
  mutationCache: new MutationCache({
    onError: (err, _vars, _ctx, mutation) => {
      Sentry.captureException(err, {
        tags: { source: "react-query-mutation" },
        extra: { mutationKey: mutation.options.mutationKey },
      });
    },
  }),
});

export function AppSpecificProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    // Skeleton later
    return null;
  }

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ConnectKitProvider
          theme="auto"
          mode="dark"
          customTheme={{
            "--ck-font-family": "var(--font-simplon-norm)",
            "--ck-connectbutton-border-radius": "0",
            "--ck-accent-color": "#2978a0",
            "--ck-accent-text-color": "#ffffff",
          }}
        >
          {children}
        </ConnectKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
