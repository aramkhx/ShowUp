import type { NextRequest } from "next/server";
import { handleProfileWrite } from "@/lib/api/writes";
import { env } from "@/lib/env";
import { getSupabaseAdmin, notConfigured } from "@/lib/supabase/server";

/** Set the signing wallet's display name (shown to hosts at the door). */
export async function PUT(req: NextRequest) {
  const sb = getSupabaseAdmin();
  if (!sb) return notConfigured();
  const raw = await req.json().catch(() => null);
  const result = await handleProfileWrite(raw, {
    domain: env.appDomain,
    now: () => Math.floor(Date.now() / 1000),
    upsertProfile: async (row) => {
      const { error } = await sb.from("profiles").upsert({ ...row, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    },
  });
  return Response.json(result.body, { status: result.status });
}
