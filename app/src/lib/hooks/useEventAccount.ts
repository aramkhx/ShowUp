"use client";
// Live Event account: websocket (onAccountChange) with a 15 s polling fallback for when the
// socket drops or is rate-limited. `version` bumps on every change, so screens can refresh
// whatever else depends on the event (registrations, vault balance).
import { useConnection } from "@solana/wallet-adapter-react";
import type { AccountInfo, PublicKey } from "@solana/web3.js";
import { useEffect, useState } from "react";
import type { EventAccount } from "@/lib/solana/accounts";
import { getReadonlyProgram } from "@/lib/solana/program";

export const POLL_MS = 15_000;

/** Decodes an Event account; null when it was closed. */
export function decodeEvent(info: Pick<AccountInfo<Buffer>, "data" | "lamports"> | null): EventAccount | null {
  if (!info || info.lamports === 0 || info.data.length === 0) return null;
  return getReadonlyProgram().coder.accounts.decode("event", info.data) as EventAccount;
}

export function useEventAccount(pda: PublicKey | null): { account: EventAccount | null | undefined; version: number } {
  const { connection } = useConnection();
  const [state, setState] = useState<{ key: string; account: EventAccount | null | undefined; version: number }>({ key: "", account: undefined, version: 0 });
  const key = pda?.toBase58() ?? "";

  useEffect(() => {
    if (!pda) return;
    let cancelled = false;
    let last = 0;
    let lastData = "";
    const apply = (info: AccountInfo<Buffer> | null) => {
      if (cancelled) return;
      last = Date.now();
      const fingerprint = info ? info.data.toString("base64") : "closed";
      if (fingerprint === lastData) return;
      lastData = fingerprint;
      let account: EventAccount | null;
      try {
        account = decodeEvent(info);
      } catch {
        account = null;
      }
      setState((s) => ({ key: pda.toBase58(), account, version: s.key === pda.toBase58() ? s.version + 1 : 1 }));
    };
    const poll = () => connection.getAccountInfo(pda, "confirmed").then(apply, () => {});
    void poll();
    const sub = connection.onAccountChange(pda, (info) => apply(info), { commitment: "confirmed" });
    const timer = setInterval(() => {
      if (Date.now() - last >= POLL_MS) void poll();
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
      void connection.removeAccountChangeListener(sub);
    };
  }, [pda, connection]);

  return state.key === key ? { account: state.account, version: state.version } : { account: undefined, version: 0 };
}
