import { PublicKey } from "@solana/web3.js";
import type { NextRequest } from "next/server";
import { fetchLumaImage, handleBanner, MAX_BANNER_BYTES, type BannerPayload } from "@/lib/api/banner";
import type { SignedWrite } from "@/lib/auth/signedWrite";
import { env } from "@/lib/env";
import { fetchEvent } from "@/lib/solana/accounts";
import { getSupabaseAdmin, notConfigured } from "@/lib/supabase/server";

/**
 * POST multipart: "request" = JSON SignedWrite<BannerPayload>, "file" = the image
 * (omitted when importing a Luma cover by URL). Returns { url }.
 */
export async function POST(req: NextRequest) {
  const sb = getSupabaseAdmin();
  if (!sb) return notConfigured();
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BANNER_BYTES + 64 * 1024) return Response.json({ error: "That image is over 5 MB. Pick a smaller one." }, { status: 413 });

  let signed: SignedWrite<BannerPayload>;
  let file: Uint8Array | null = null;
  try {
    const form = await req.formData();
    signed = JSON.parse(String(form.get("request") ?? "null"));
    const f = form.get("file");
    if (f && typeof f !== "string") file = new Uint8Array(await f.arrayBuffer());
  } catch {
    return Response.json({ error: "Malformed request" }, { status: 400 });
  }
  const event = signed?.payload?.event;
  try {
    new PublicKey(event);
  } catch {
    return Response.json({ error: "Not an event address" }, { status: 400 });
  }

  const result = await handleBanner(event, signed, file, {
    domain: env.appDomain,
    now: () => Math.floor(Date.now() / 1000),
    fetchEventHost: async (pda) => (await fetchEvent(new PublicKey(pda)))?.host.toBase58() ?? null,
    fetchImage: fetchLumaImage,
    store: async (pda, ext, bytes) => {
      const path = `${pda}.${ext}`;
      const other = `${pda}.${ext === "jpg" ? "png" : "jpg"}`;
      const up = await sb.storage.from("banners").upload(path, bytes, { contentType: ext === "jpg" ? "image/jpeg" : "image/png", upsert: true });
      if (up.error) throw new Error(up.error.message);
      await sb.storage.from("banners").remove([other]); // switching JPG <-> PNG leaves no stale copy
      // Cache-bust so a replaced banner shows right away.
      return `${sb.storage.from("banners").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    },
  });
  return Response.json(result.body, { status: result.status });
}
