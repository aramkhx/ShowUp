"use client";
// "/": Explore. Signed out (and no wallet about to auto-connect), phone widths land on the
// hero first; browser widths always show it.
import { useWallet } from "@solana/wallet-adapter-react";
import { Explore } from "@/components/screens/Explore";
import { usePlatform, useRememberedWallet } from "@/lib/hooks/useClient";

export function Home() {
  const { connected, connecting } = useWallet();
  const platform = usePlatform();
  const remembered = useRememberedWallet();
  if (platform === null) return <Explore />; // server render + hydration
  const signedOut = !connected && !connecting && !remembered;
  return <Explore heroOnPhone={signedOut} />;
}
