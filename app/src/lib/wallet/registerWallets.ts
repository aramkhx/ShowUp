"use client";
// Registers the extra Wallet Standard wallets once: Mobile Wallet Adapter (Android) and
// Seeker Connect (only on a Seeker, and only when a relay is configured).
// Browser-extension wallets (Phantom, Solflare, Backpack, ...) register themselves.
import {
  createDefaultAuthorizationCache,
  createDefaultChainSelector,
  createDefaultWalletNotFoundHandler,
  registerMwa,
} from "@solana-mobile/wallet-standard-mobile";
import { env, walletChain } from "@/lib/env";

let registered = false;

/**
 * There is no browser API that proves the device is a Seeker (Solana Mobile's docs
 * only offer the Seeker Genesis Token check, after connecting). The device model from
 * user-agent client hints is a hint, not proof; it only decides whether to offer
 * "Connect with Seeker".
 */
export async function looksLikeSeeker(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  if (/seeker/i.test(navigator.userAgent)) return true;
  const uad = (navigator as Navigator & {
    userAgentData?: { getHighEntropyValues(hints: string[]): Promise<{ model?: string }> };
  }).userAgentData;
  if (!uad?.getHighEntropyValues) return false;
  try {
    const { model } = await uad.getHighEntropyValues(["model"]);
    return /seeker/i.test(model ?? "");
  } catch {
    return false;
  }
}

export async function registerExtraWallets(): Promise<void> {
  if (registered || typeof window === "undefined") return;
  registered = true;

  const identity = { name: "ShowUp", uri: window.location.origin, icon: "/icon.png" };

  registerMwa({
    appIdentity: identity,
    authorizationCache: createDefaultAuthorizationCache(),
    chains: [walletChain],
    chainSelector: createDefaultChainSelector(),
    onWalletNotFound: createDefaultWalletNotFoundHandler(),
  });

  if (env.seekerRelayDomain && (await looksLikeSeeker())) {
    const { registerSeekerConnect } = await import("@solana-mobile/seeker-connect-wallet-standard");
    registerSeekerConnect({ identity, relayDomain: env.seekerRelayDomain, chain: walletChain });
  }
}
