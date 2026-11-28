import { PublicKey } from "@solana/web3.js";
import type { NextRequest } from "next/server";
import { handleEventWrite } from "@/lib/api/writes";
import { env } from "@/lib/env";
import { fetchEvent } from "@/lib/solana/accounts";
import { bannerUrlPrefix, getSupabaseAdmin, notConfigured } from "@/lib/supabase/server";

/** Save an event's off-chain details. Signed by the host's wallet; host checked on chain. */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/events/[event]">) {
  const { event } = await ctx.params;
  let eventKey: PublicKey;
  try {
    eventKey = new PublicKey(event);
  } catch {
    return Response.json({ error: "Not an event address" }, { status: 400 });
  }
  const sb = getSupabaseAdmin();
  if (!sb) return notConfigured();

  const raw = await req.json().catch(() => null);
  const result = await handleEventWrite(eventKey.toBase58(), raw, {
    domain: env.appDomain,
    now: () => Math.floor(Date.now() / 1000),
    fetchEventHost: async (pda) => (await fetchEvent(new PublicKey(pda)))?.host.toBase58() ?? null,
    bannerUrlPrefix: bannerUrlPrefix(),
    upsertEvent: async (row) => {
      const { error } = await sb.from("events").upsert({ ...row, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    },
  });
  return Response.json(result.body, { status: result.status });
}
