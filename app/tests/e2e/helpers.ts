import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

function envLocal(): { [k: string]: string } {
  const text = readFileSync(resolve(__dirname, "../../.env.local"), "utf8");
  return Object.fromEntries(
    text
      .split("\n")
      .map((l) => /^([A-Z0-9_]+)=(.*)$/.exec(l.trim()))
      .filter((m): m is RegExpExecArray => Boolean(m))
      .map((m) => [m[1], m[2]]),
  );
}

/** An upcoming event's PDA, read with the public (anon) key: no RPC, no UI. */
export async function anUpcomingEventPda(): Promise<string> {
  const env = envLocal();
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });
  const { data, error } = await sb
    .from("events")
    .select("event_pda")
    .gte("ends_at", new Date().toISOString())
    .order("ends_at", { ascending: true })
    .limit(1)
    .single();
  if (error || !data) throw new Error(`No upcoming event in Supabase (run pnpm seed-demo): ${error?.message}`);
  return data.event_pda as string;
}
