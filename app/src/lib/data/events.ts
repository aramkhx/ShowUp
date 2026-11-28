// Event data = chain account (money, counts, times, status) + Supabase details (text,
// banner). The chain is the source of truth; an event without details still shows.
import { PublicKey } from "@solana/web3.js";
import type { PosterColor } from "@/components/ui/Poster";
import { env } from "@/lib/env";
import { nowSec } from "@/lib/format";
import { fetchEvent, fetchEvents, statusOf, type EventAccount } from "@/lib/solana/accounts";
import { hostPda } from "@/lib/solana/pdas";
import { getReadonlyProgram } from "@/lib/solana/program";
import { getSupabase } from "@/lib/supabase/browser";

export type EventDetailsRow = {
  event_pda: string;
  host: string;
  title: string;
  description: string;
  place: string;
  place_detail: string;
  doors_at: string | null;
  ends_at: string;
  banner_url: string | null;
  banner_focus_y: number;
  poster_color: PosterColor;
};

export type EventView = {
  pda: PublicKey;
  chain: EventAccount;
  details: EventDetailsRow | null;
  hostVerified: boolean;
  hostName: string | null;
};

const DETAIL_COLS = "event_pda,host,title,description,place,place_detail,doors_at,ends_at,banner_url,banner_focus_y,poster_color";

// Events already loaded in this tab, so opening one renders its banner straight away (and
// the Explore poster can grow into it). The page still re-reads the chain right after.
const seen = new Map<string, EventView>();
function remember(e: EventView): EventView {
  seen.set(e.pda.toBase58(), e);
  return e;
}
export function cachedEvent(pda: string): EventView | undefined {
  return seen.get(pda);
}

export function titleOf(e: EventView): string {
  return e.details?.title ?? "Untitled event";
}

export function posterOf(e: EventView): PosterColor {
  return e.details?.poster_color ?? "blue";
}

async function hostInfo(hosts: PublicKey[]): Promise<{ verified: Map<string, boolean>; names: Map<string, string> }> {
  const unique = [...new Map(hosts.map((h) => [h.toBase58(), h])).values()];
  const program = getReadonlyProgram();
  const profiles = await program.account.hostProfile.fetchMultiple(unique.map((h) => hostPda(h)));
  const verified = new Map(unique.map((h, i) => [h.toBase58(), Boolean(profiles[i]?.verified)]));
  const names = new Map<string, string>();
  const sb = getSupabase();
  if (sb && unique.length) {
    const { data } = await sb.from("profiles").select("wallet,display_name").in("wallet", unique.map((h) => h.toBase58()));
    for (const r of data ?? []) names.set(r.wallet as string, r.display_name as string);
  }
  return { verified, names };
}

/** Open events that still take RSVPs or check-ins, soonest first. */
export async function loadUpcoming(): Promise<EventView[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("events")
    .select(DETAIL_COLS)
    .gte("ends_at", new Date().toISOString())
    .order("ends_at", { ascending: true })
    .limit(60);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as EventDetailsRow[];
  if (!rows.length) return [];

  const pdas = rows.map((r) => new PublicKey(r.event_pda));
  const chain = await fetchEvents(pdas);
  const now = nowSec();
  const live = rows
    .map((details, i) => ({ details, pda: pdas[i], chain: chain[i] }))
    .filter((x): x is { details: EventDetailsRow; pda: PublicKey; chain: EventAccount } => Boolean(x.chain))
    .filter((x) => statusOf(x.chain) === "open" && x.chain.checkinCloseTs.toNumber() >= now);

  const { verified, names } = await hostInfo(live.map((x) => x.chain.host));
  return live
    .map((x) =>
      remember({
        ...x,
        hostVerified: verified.get(x.chain.host.toBase58()) ?? false,
        hostName: names.get(x.chain.host.toBase58()) ?? null,
      }),
    )
    .sort((a, b) => a.chain.startTs.toNumber() - b.chain.startTs.toNumber());
}

/** One event by PDA; null when it doesn't exist on chain (never created, or closed). */
export async function loadEvent(pda: PublicKey): Promise<EventView | null> {
  // An address that isn't a ShowUp Event (another program's account) is "not found",
  // not an error. Only accounts owned by our program are decoded.
  const info = await getReadonlyProgram().provider.connection.getAccountInfo(pda);
  if (!info || !info.owner.equals(env.programId)) return null;
  let chain: EventAccount | null;
  try {
    chain = await fetchEvent(pda);
  } catch {
    return null; // owned by us but not an Event (e.g. a Registration address)
  }
  if (!chain) return null;
  const sb = getSupabase();
  const details = sb
    ? (((await sb.from("events").select(DETAIL_COLS).eq("event_pda", pda.toBase58()).maybeSingle()).data as EventDetailsRow | null) ?? null)
    : null;
  const { verified, names } = await hostInfo([chain.host]);
  return remember({
    pda,
    chain,
    details,
    hostVerified: verified.get(chain.host.toBase58()) ?? false,
    hostName: names.get(chain.host.toBase58()) ?? null,
  });
}
