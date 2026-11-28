// Banner upload rules (brief): JPG/PNG, at least 1200x675, at most 5 MB, only the event's
// host may upload or replace it. The signed payload includes the file's SHA-256 (or the
// Luma cover URL), so the signature covers exactly what gets stored.
import { imageSize } from "image-size";
import { isLumaImage } from "@/lib/api/luma";
import type { HttpResult } from "@/lib/api/writes";
import { sha256Hex, verifyWrite, type SignedWrite } from "@/lib/auth/signedWrite";

export const MAX_BANNER_BYTES = 5 * 1024 * 1024;
export const MIN_W = 1200;
export const MIN_H = 675;

export type BannerPayload = { event: string; sha256: string } | { event: string; sourceUrl: string };

export type BannerDeps = {
  domain: string;
  now: () => number;
  fetchEventHost: (eventPda: string) => Promise<string | null>;
  /** Downloads an allowed Luma cover (size-capped). */
  fetchImage: (url: string) => Promise<Uint8Array>;
  /** Stores the file (replacing any previous banner) and returns its public URL. */
  store: (eventPda: string, ext: "jpg" | "png", bytes: Uint8Array) => Promise<string>;
};

export async function bytesSha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Checks the real type and size from the bytes, not from the file name or header. */
export function checkImage(bytes: Uint8Array): { ok: true; ext: "jpg" | "png" } | { ok: false; error: string } {
  if (bytes.length > MAX_BANNER_BYTES) return { ok: false, error: "That image is over 5 MB. Pick a smaller one." };
  let dims: { width?: number; height?: number; type?: string };
  try {
    dims = imageSize(bytes);
  } catch {
    return { ok: false, error: "That file isn't a JPG or PNG image." };
  }
  const ext = dims.type === "jpg" || dims.type === "jpeg" ? "jpg" : dims.type === "png" ? "png" : null;
  if (!ext) return { ok: false, error: "Banners must be JPG or PNG." };
  if ((dims.width ?? 0) < MIN_W || (dims.height ?? 0) < MIN_H) {
    return { ok: false, error: `That image is ${dims.width}×${dims.height}. Banners need at least 1200×675.` };
  }
  return { ok: true, ext };
}

export async function handleBanner(
  eventPda: string,
  req: SignedWrite<BannerPayload>,
  file: Uint8Array | null,
  deps: BannerDeps,
): Promise<HttpResult> {
  const payload = req.payload;
  if (!payload || typeof payload !== "object" || payload.event !== eventPda) {
    return { status: 400, body: { error: "Malformed request" } };
  }
  const v = await verifyWrite(req, { domain: deps.domain, kind: "banner", target: eventPda }, deps.now());
  if (!v.ok) return { status: 401, body: { error: v.reason } };

  const host = await deps.fetchEventHost(eventPda);
  if (!host) return { status: 404, body: { error: "This event isn't on chain yet. Wait for it to confirm." } };
  if (host !== req.wallet) return { status: 403, body: { error: "Only the event's host can change its banner" } };

  let bytes: Uint8Array;
  if ("sourceUrl" in payload) {
    if (!isLumaImage(payload.sourceUrl)) return { status: 400, body: { error: "Covers can only be imported from Luma." } };
    try {
      bytes = await deps.fetchImage(payload.sourceUrl);
    } catch {
      return { status: 502, body: { error: "Couldn't download the Luma cover. Upload the image instead." } };
    }
  } else {
    if (!file) return { status: 400, body: { error: "No image was sent." } };
    if (file.length > MAX_BANNER_BYTES) return { status: 413, body: { error: "That image is over 5 MB. Pick a smaller one." } };
    if ((await bytesSha256(file)) !== payload.sha256) {
      return { status: 401, body: { error: "The image doesn't match what was signed" } };
    }
    bytes = file;
  }

  const check = checkImage(bytes);
  if (!check.ok) return { status: 400, body: { error: check.error } };
  const url = await deps.store(eventPda, check.ext, bytes);
  return { status: 200, body: { ok: true, url } };
}

/** Fetches a Luma cover: allowed hosts only (also after redirects), 15 s, 5 MB cap. */
export async function fetchLumaImage(url: string): Promise<Uint8Array> {
  if (!isLumaImage(url)) throw new Error("not a Luma image");
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: "follow" });
  if (!res.ok || !isLumaImage(res.url)) throw new Error(`fetch failed: ${res.status}`);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BANNER_BYTES) throw new Error("too big");
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > MAX_BANNER_BYTES) throw new Error("too big");
  return buf;
}

export { sha256Hex };
