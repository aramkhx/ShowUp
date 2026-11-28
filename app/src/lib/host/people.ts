// The guest list for one event: every open Registration with the attendee's display name
// (Supabase) and band (their UserProfile). Used by the door scanner and the host dashboard.
import type { PublicKey } from "@solana/web3.js";
import { tierFor, type Tier } from "@/lib/money";
import { fetchRegistrationsForEvent, regStatusOf } from "@/lib/solana/accounts";
import { profilePda } from "@/lib/solana/pdas";
import { getReadonlyProgram } from "@/lib/solana/program";
import { getSupabase } from "@/lib/supabase/browser";

export type Person = { attendee: string; status: "registered" | "attended"; checkedInAt: number; deposit: bigint; name: string | null; tier: Tier };
export const short = (w: string) => `${w.slice(0, 4)}…${w.slice(-4)}`;
export const nameOf = (p: Pick<Person, "name" | "attendee">) => p.name ?? short(p.attendee);

export async function loadPeople(event: PublicKey): Promise<Person[]> {
  const regs = await fetchRegistrationsForEvent(event);
  const wallets = regs.map((r) => r.account.attendee);
  const [profiles, names] = await Promise.all([
    wallets.length ? getReadonlyProgram().account.userProfile.fetchMultiple(wallets.map((w) => profilePda(w))) : Promise.resolve([]),
    (async () => {
      const sb = getSupabase();
      const map = new Map<string, string>();
      if (!sb || !wallets.length) return map;
      const { data } = await sb.from("profiles").select("wallet,display_name").in("wallet", wallets.map((w) => w.toBase58()));
      for (const r of data ?? []) map.set(r.wallet as string, r.display_name as string);
      return map;
    })(),
  ]);
  return regs
    .map((r, i) => {
      const w = r.account.attendee.toBase58();
      const p = profiles[i];
      return {
        attendee: w,
        status: regStatusOf(r.account),
        checkedInAt: r.account.checkedInAt.toNumber(),
        deposit: BigInt(r.account.deposit.toString()),
        name: names.get(w) ?? null,
        tier: tierFor(p ? { attended: p.attended, noShows: p.noShows } : null),
      };
    })
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
}

