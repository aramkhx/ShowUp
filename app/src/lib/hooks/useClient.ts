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

const WEB_QUERY = "(min-width: 760px)";
function subscribeWeb(onChange: () => void) {
  const mq = window.matchMedia(WEB_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** True at browser widths (760px and up), false on phones, null until known. */
export function useIsWeb(): boolean | null {
  return useSyncExternalStore(
    subscribeWeb,
    () => window.matchMedia(WEB_QUERY).matches,
    () => null,
  );
}
