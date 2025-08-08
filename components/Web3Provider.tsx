'use client';

import { DynamicContextProvider, DynamicWidget } from '@dynamic-labs/sdk-react-core';
import { EthereumWalletConnectors } from '@dynamic-labs/ethereum';
import { DynamicWagmiConnector } from '@dynamic-labs/wagmi-connector';
import { WagmiProvider } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { wagmiConfig } from '@/lib/web3-config';
import { ReactNode, useState } from 'react';
import ServiceWorkerManager from './ServiceWorkerManager';

const queryClient = new QueryClient();

interface Web3ProviderProps {
  children: ReactNode;
}

export default function Web3Provider({ children }: Web3ProviderProps) {
  const [mounted, setMounted] = useState(false);

  // Handle hydration issues
  if (typeof window !== 'undefined' && !mounted) {
    setMounted(true);
  }

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p>Loading Web3 provider...</p>
        </div>
      </div>
    );
  }

  return (
    <DynamicContextProvider
      settings={{
        environmentId: process.env.NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID || 'b3d4f7b0-1234-5678-9abc-def012345678',
        walletConnectors: [EthereumWalletConnectors],
        networkValidationMode: 'always',
        initialAuthenticationMode: 'connect-only',
        displaySiweStatement: false,
        // Persist connection state
        shadowDOMEnabled: false,
        cssOverrides: `
          .dynamic-widget-modal {
            z-index: 999999 !important;
          }
        `,
      }}
    >
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <DynamicWagmiConnector>
            <ServiceWorkerManager />
            {children}
          </DynamicWagmiConnector>
        </QueryClientProvider>
      </WagmiProvider>
    </DynamicContextProvider>
  );
}