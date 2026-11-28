"use client";
// "/": Welcome on phones when signed out (and no wallet is about to auto-connect);
// Explore otherwise. Browser layouts (step 10) add the web hero.
import { useWallet } from "@solana/wallet-adapter-react";
import { Explore } from "@/components/screens/Explore";
import { Welcome } from "@/components/screens/Welcome";
import { usePlatform, useRememberedWallet } from "@/lib/hooks/useClient";

export function Home() {
  const { connected, connecting } = useWallet();
  const platform = usePlatform();
  const remembered = useRememberedWallet();
  if (platform === null) return <Explore />; // server render + hydration
  const signedOut = !connected && !connecting && !remembered;
  if (platform !== "desktop" && signedOut) return <Welcome />;
  return <Explore />;
}
