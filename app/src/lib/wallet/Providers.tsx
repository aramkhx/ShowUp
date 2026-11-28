"use client";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { useEffect, useMemo, type ReactNode } from "react";
import { ConnectScreens } from "@/components/connect/ConnectScreens";
import { env } from "@/lib/env";
import { MeProvider } from "@/lib/hooks/useMe";
import { ConnectFlowProvider, LAST_WALLET_KEY, WALLET_ERROR_EVENT } from "@/lib/wallet/ConnectFlowProvider";
import { DevWalletAdapter, devWalletEnabled } from "@/lib/wallet/devWallet";
import { registerExtraWallets } from "@/lib/wallet/registerWallets";

/**
 * Wallet Standard auto-detection finds every installed wallet, so `wallets` is empty.
 * No @solana/wallet-adapter-react-ui: our own screens render the connect flow.
 */
export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    void registerExtraWallets();
  }, []);
  // Dev-only test wallet (NEXT_PUBLIC_DEV_WALLET=1); empty in production.
  const wallets = useMemo(() => (devWalletEnabled() ? [new DevWalletAdapter()] : []), []);

  return (
    <ConnectionProvider endpoint={env.rpcUrl} config={{ commitment: "confirmed" }}>
      <WalletProvider
        wallets={wallets}
        autoConnect
        localStorageKey={LAST_WALLET_KEY}
        onError={(error) => window.dispatchEvent(new CustomEvent(WALLET_ERROR_EVENT, { detail: error }))}
      >
        <MeProvider>
          <ConnectFlowProvider>
            {children}
            <ConnectScreens />
          </ConnectFlowProvider>
        </MeProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
