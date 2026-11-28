"use client";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { useEffect, type ReactNode } from "react";
import { env } from "@/lib/env";
import { ConnectFlowProvider, LAST_WALLET_KEY } from "@/lib/wallet/ConnectFlowProvider";
import { registerExtraWallets } from "@/lib/wallet/registerWallets";

/**
 * Wallet Standard auto-detection finds every installed wallet, so `wallets` is empty.
 * No @solana/wallet-adapter-react-ui: our own screens render the connect flow.
 */
export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    void registerExtraWallets();
  }, []);

  return (
    <ConnectionProvider endpoint={env.rpcUrl} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={[]} autoConnect localStorageKey={LAST_WALLET_KEY}>
        <ConnectFlowProvider>{children}</ConnectFlowProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
