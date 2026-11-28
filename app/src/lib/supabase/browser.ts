// Read-only Supabase client for the browser (anon key, RLS allows public select).
// Writes never go through this client: they go to our signed-write API routes.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

/** null when Supabase isn't configured (the app still works from chain data). */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  client = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return client;
}

export async function fetchDisplayName(wallet: string): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.from("profiles").select("display_name").eq("wallet", wallet).maybeSingle();
  return (data?.display_name as string | undefined) ?? null;
}
