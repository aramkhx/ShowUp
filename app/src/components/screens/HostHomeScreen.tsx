"use client";
// /host: the events this wallet hosts (still on chain), and "New event".
import { FORWARD } from "@/components/motion/PageTransition";
import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/Bits";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { FloatingNav } from "@/components/ui/Nav";
import { PosterThumb } from "@/components/ui/Poster";
import type { EventDetailsRow } from "@/lib/data/events";
import { dayOfMonth, fmtDayTime } from "@/lib/format";
import { fetchEventsForHost, statusOf, type EventAccount } from "@/lib/solana/accounts";
import { explainError } from "@/lib/solana/errors";
import { getSupabase } from "@/lib/supabase/browser";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

type Row = { pda: string; chain: EventAccount; details: EventDetailsRow | null };

const STATUS_LINE = { open: "", finalized: "Settling", cancelled: "Cancelled" } as const;

export function HostHomeScreen() {
  const { publicKey } = useWallet();
  const flow = useConnectFlow();
  const [rows, setRows] = useState<{ wallet: string; list: Row[] } | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    if (!publicKey) return;
    (async () => {
      const events = await fetchEventsForHost(publicKey);
      const sb = getSupabase();
      const pdas = events.map((e) => e.publicKey.toBase58());
      const details = new Map<string, EventDetailsRow>();
      if (sb && pdas.length) {
        const { data } = await sb.from("events").select("*").in("event_pda", pdas);
        for (const d of (data ?? []) as EventDetailsRow[]) details.set(d.event_pda, d);
      }
      return events
        .map((e) => ({ pda: e.publicKey.toBase58(), chain: e.account, details: details.get(e.publicKey.toBase58()) ?? null }))
        .sort((a, b) => b.chain.startTs.toNumber() - a.chain.startTs.toNumber());
    })().then(
      (list) => !cancelled && setRows({ wallet: publicKey.toBase58(), list }),
      (e) => !cancelled && setError(e),
    );
    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  const mine = rows && rows.wallet === publicKey?.toBase58() ? rows.list : null;

  return (
    <div className="mx-auto min-h-dvh web:max-w-[430px] pb-32">
      <div className="flex items-center justify-between px-5 pt-5">
        <h1 className="type-display m-0 text-[30px]" style={{ fontStretch: "118%" }}>
          Host
        </h1>
        {publicKey ? (
          <ButtonLink href="/host/new" size="sm" icon={<Icon name="plus" size={18} />}>
            New event
          </ButtonLink>
        ) : null}
      </div>
      {!publicKey ? (
        <div className="mx-4 mt-5">
          <EmptyState line="Connect the wallet you host with." action={<Button size="md" onClick={flow.open}>Connect wallet</Button>} />
        </div>
      ) : error ? (
        <div className="mx-4 mt-5">
          <ErrorNote {...explainError(error)} onRetry={() => location.reload()} />
        </div>
      ) : !mine ? (
        <div className="mx-4 mt-5 flex flex-col gap-3" role="status" aria-busy="true" aria-label="Loading your events">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : mine.length === 0 ? (
        <div className="mx-4 mt-5">
          <EmptyState line="You aren't hosting anything yet." action={<ButtonLink href="/host/new" size="md">Create an event</ButtonLink>} />
        </div>
      ) : (
        <ul className="m-0 mt-4 list-none px-5 py-0">
          {mine.map((r, i) => {
            const start = r.chain.startTs.toNumber();
            const status = STATUS_LINE[statusOf(r.chain)];
            return (
              <li key={r.pda}>
                <Link transitionTypes={FORWARD} href={`/host/${r.pda}`} className={`flex items-center gap-3.5 py-2.5 text-ink no-underline ${i < mine.length - 1 ? "border-b border-[#DCDDE7]" : ""}`}>
                  <PosterThumb color={r.details?.poster_color ?? "blue"} day={dayOfMonth(start)} photoUrl={r.details?.banner_url} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[16px] font-[650]">{r.details?.title ?? "Untitled event"}</div>
                    <div className="mt-0.5 truncate text-[14px] text-quiet">
                      {fmtDayTime(start)} · {r.chain.registeredCount} going{status ? ` · ${status}` : ""}
                    </div>
                  </div>
                  <span className="text-quiet">
                    <Icon name="chevron" size={20} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <FloatingNav />
    </div>
  );
}
