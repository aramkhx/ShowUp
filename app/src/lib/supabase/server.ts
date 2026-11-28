import "server-only";
// Service-role client for API routes. Only used after a route has verified a wallet
// signature (and, for events, the on-chain host). Never import this from client code.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let admin: SupabaseClient | null | undefined;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (admin !== undefined) return admin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  admin = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return admin;
}

/** Public URL prefix of the "banners" bucket, or null when Supabase isn't configured. */
export function bannerUrlPrefix(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return url ? `${url.replace(/\/$/, "")}/storage/v1/object/public/banners/` : null;
}

export const notConfigured = () =>
  Response.json(
    { error: "Supabase isn't set up yet. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY." },
    { status: 503 },
  );
