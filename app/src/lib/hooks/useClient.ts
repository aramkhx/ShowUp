"use client";
// Client-only values without setState-in-effect: null during SSR and hydration, the real
// value afterwards (React re-renders when the client snapshot differs).
import { useSyncExternalStore } from "react";
import { detectPlatform, type Platform } from "@/lib/wallet/connectFlow";

const noop = () => () => undefined;

export function usePlatform(): Platform | null {
  return useSyncExternalStore(
    noop,
    () => detectPlatform(navigator.userAgent),
    () => null,
  );
}

/** True when wallet-adapter remembers a wallet (so autoConnect is about to run). */
export function useRememberedWallet(): boolean | null {
  return useSyncExternalStore(
    noop,
    () => Boolean(localStorage.getItem("walletName")),
    () => null,
  );
}
