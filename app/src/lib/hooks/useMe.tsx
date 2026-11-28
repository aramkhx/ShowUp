"use client";
// The connected wallet's state, shared app-wide: reputation record, tier, display name,
// balances. One fetch per wallet; call refresh() after an RSVP, faucet or name change.
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { env } from "@/lib/env";
import { tierFor, type Record, type Tier } from "@/lib/money";
import { fetchProfile } from "@/lib/solana/accounts";
import { fetchDisplayName } from "@/lib/supabase/browser";

export type Me = {
  wallet: string;
  record: Record | null;
  tier: Tier;
  name: string | null;
  usdc: bigint;
  lamports: bigint;
  hasUsdcAccount: boolean;
};

type MeState = { me: Me | null; loading: boolean; refresh: () => Promise<void> };

const Ctx = createContext<MeState>({ me: null, loading: false, refresh: async () => undefined });

export const useMe = () => useContext(Ctx);

export function MeProvider({ children }: { children: ReactNode }) {
  const { publicKey } = useWallet();
  const { connection } = useConnection();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!publicKey) {
      setMe(null);
      return;
    }
    setLoading(true);
    try {
      const ata = getAssociatedTokenAddressSync(env.usdcMint, publicKey);
      const [profile, name, lamports, bal] = await Promise.all([
        fetchProfile(publicKey).catch(() => null),
        fetchDisplayName(publicKey.toBase58()).catch(() => null),
        connection.getBalance(publicKey).catch(() => 0),
        connection.getTokenAccountBalance(ata).catch(() => null),
      ]);
      const record = profile ? { attended: profile.attended, noShows: profile.noShows } : null;
      setMe({
        wallet: publicKey.toBase58(),
        record,
        tier: tierFor(record),
        name,
        usdc: bal ? BigInt(bal.value.amount) : 0n,
        lamports: BigInt(lamports),
        hasUsdcAccount: Boolean(bal),
      });
    } finally {
      setLoading(false);
    }
  }, [publicKey, connection]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ me, loading, refresh }), [me, loading, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
