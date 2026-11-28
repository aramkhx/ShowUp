// A wallet's tickets: open Registrations on chain (+ event + details), and settled
// results indexed into Supabase (step 9).
import type { PublicKey } from "@solana/web3.js";
import type { EventDetailsRow } from "@/lib/data/events";
import { nowSec } from "@/lib/format";
import {
  fetchEvents,
  fetchRegistrationsForAttendee,
  statusOf,
  type EventAccount,
  type RegistrationAccount,
} from "@/lib/solana/accounts";
import { getSupabase } from "@/lib/supabase/browser";

export type TicketView = {
  pda: PublicKey;
  reg: RegistrationAccount;
  chain: EventAccount;
  details: EventDetailsRow | null;
};

export type ResultRow = {
  event_pda: string;
  outcome: "attended" | "no_show" | "refund";
  deposit: bigint;
  payout: bigint;
  at: number | null; // unix seconds
  title: string;
};

export type MyTickets = {
  /** Open events that still take RSVPs or check-ins, soonest first. */
  upcoming: TicketView[];
  /** RSVPs whose event ended or was cancelled but isn't settled for this wallet yet. */
  waiting: TicketView[];
  /** Settled results, newest first. */
  results: ResultRow[];
};

const DETAIL_COLS = "event_pda,host,title,description,place,place_detail,doors_at,ends_at,banner_url,banner_focus_y,poster_color";

/** Splits open registrations into upcoming vs waiting to be settled. Pure. */
export function splitTickets(tickets: TicketView[], now: number): Pick<MyTickets, "upcoming" | "waiting"> {
  const upcoming: TicketView[] = [];
  const waiting: TicketView[] = [];
  for (const t of tickets) {
    const live = statusOf(t.chain) === "open" && now <= t.chain.checkinCloseTs.toNumber();
    (live ? upcoming : waiting).push(t);
  }
  upcoming.sort((a, b) => a.chain.startTs.toNumber() - b.chain.startTs.toNumber());
  waiting.sort((a, b) => b.chain.startTs.toNumber() - a.chain.startTs.toNumber());
  return { upcoming, waiting };
}

export async function loadMyTickets(wallet: PublicKey): Promise<MyTickets> {
  const regs = await fetchRegistrationsForAttendee(wallet);
  const events = await fetchEvents(regs.map((r) => r.account.event));
  const sb = getSupabase();

  const pdas = regs.map((r) => r.account.event.toBase58());
  const detailsByPda = new Map<string, EventDetailsRow>();
  let results: ResultRow[] = [];
  if (sb) {
    const [details, res] = await Promise.all([
      pdas.length ? sb.from("events").select(DETAIL_COLS).in("event_pda", pdas) : Promise.resolve({ data: [] }),
      sb
        .from("results")
        .select("event_pda,outcome,deposit,payout,block_time")
        .eq("attendee", wallet.toBase58())
        .order("block_time", { ascending: false })
        .limit(30),
    ]);
    for (const d of (details.data ?? []) as EventDetailsRow[]) detailsByPda.set(d.event_pda, d);
    const rows = (res.data ?? []) as { event_pda: string; outcome: ResultRow["outcome"]; deposit: number; payout: number; block_time: string | null }[];
    const titles = new Map<string, string>();
    const missing = rows.map((r) => r.event_pda).filter((p) => !detailsByPda.has(p));
    if (missing.length) {
      const { data } = await sb.from("events").select("event_pda,title").in("event_pda", missing);
      for (const t of data ?? []) titles.set(t.event_pda as string, t.title as string);
    }
    results = rows.map((r) => ({
      event_pda: r.event_pda,
      outcome: r.outcome,
      deposit: BigInt(r.deposit),
      payout: BigInt(r.payout),
      at: r.block_time ? Math.floor(new Date(r.block_time).getTime() / 1000) : null,
      title: detailsByPda.get(r.event_pda)?.title ?? titles.get(r.event_pda) ?? "An event",
    }));
  }

  const tickets: TicketView[] = [];
  regs.forEach((r, i) => {
    const chain = events[i];
    if (chain) tickets.push({ pda: r.account.event, reg: r.account, chain, details: detailsByPda.get(r.account.event.toBase58()) ?? null });
  });
  return { ...splitTickets(tickets, nowSec()), results };
}

/** "you came", "you didn't come", "refunded" for a result row. */
export function resultLine(r: ResultRow): { text: string; delta: bigint } {
  if (r.outcome === "attended") return { text: r.payout === r.deposit ? "everyone came" : "you came", delta: r.payout - r.deposit };
  if (r.outcome === "no_show") return { text: "you didn't come", delta: -r.deposit };
  return { text: "refunded", delta: 0n };
}
