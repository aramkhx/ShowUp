// "Import from Luma": Firecrawl v2 JSON extraction of a Luma event page, mapped onto
// the create-event form. Pure parts are unit-tested; the route wires in Firecrawl.
import { z } from "zod";
import type { HttpResult } from "@/lib/api/writes";

export const LUMA_HOSTS = new Set(["lu.ma", "www.lu.ma", "luma.com", "www.luma.com"]);

/** Normalizes "lu.ma/abc" or "https://luma.com/abc" to an https URL, or null if not Luma. */
export function lumaUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.trim();
  if (!text || text.length > 300) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!LUMA_HOSTS.has(url.hostname.toLowerCase())) return null;
    if (url.pathname.length < 2) return null; // needs an event path
    url.protocol = "https:";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

/** What we ask Firecrawl to extract (JSON schema via zod). */
export const lumaSchema = z.object({
  title: z.string().nullable().optional(),
  start: z.string().nullable().optional().describe("Start date-time, ISO 8601 with time zone offset"),
  end: z.string().nullable().optional().describe("End date-time, ISO 8601 with time zone offset"),
  place: z.string().nullable().optional().describe("Venue name"),
  place_detail: z.string().nullable().optional().describe("Address or room, one short line"),
  description: z.string().nullable().optional().describe("Event description as plain text"),
  cover_image_url: z.string().nullable().optional().describe("URL of the event's cover image"),
});

export const LUMA_PROMPT =
  "Extract this Luma event: title, start and end date-times (ISO 8601 with time zone offset), venue name, address line, description as plain text, and the cover image URL.";

export type CopiedField = "name" | "date" | "place" | "about" | "cover";

export type LumaImport = {
  title: string | null;
  start: number | null; // unix seconds
  end: number | null;
  place: string | null;
  place_detail: string | null;
  description: string | null;
  cover_image_url: string | null;
  copied: CopiedField[];
};

const clean = (s: unknown, max: number) => {
  if (typeof s !== "string") return null;
  const t = s.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};

const toUnix = (s: unknown): number | null => {
  if (typeof s !== "string" || !s.trim()) return null;
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
};

/** Only Luma's image CDNs are accepted for the cover (the banner route fetches it). */
export function isLumaImage(url: string | null): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)(lumacdn\.com|lu\.ma|luma\.com)$/i.test(u.hostname);
  } catch {
    return false;
  }
}

export function mapLuma(json: unknown): LumaImport {
  const parsed = lumaSchema.safeParse(json ?? {});
  const d = parsed.success ? parsed.data : {};
  const title = clean(d.title, 80);
  const start = toUnix(d.start);
  let end = toUnix(d.end);
  if (start !== null && end !== null && end <= start) end = null;
  const place = clean(d.place, 120);
  const place_detail = clean(d.place_detail, 120);
  const description = typeof d.description === "string" && d.description.trim() ? d.description.trim().slice(0, 4000) : null;
  const cover = clean(d.cover_image_url, 600);
  const cover_image_url = isLumaImage(cover) ? cover : null;

  const copied: CopiedField[] = [];
  if (title) copied.push("name");
  if (start) copied.push("date");
  if (place) copied.push("place");
  if (description) copied.push("about");
  if (cover_image_url) copied.push("cover");
  return { title, start, end, place, place_detail, description, cover_image_url, copied };
}

export async function handleLuma(
  raw: unknown,
  deps: { configured: boolean; scrape: (url: string) => Promise<unknown>; log?: (message: string) => void },
): Promise<HttpResult> {
  const url = lumaUrl((raw as { url?: unknown } | null)?.url);
  if (!url) return { status: 400, body: { error: "Paste a Luma event link, like lu.ma/your-event." } };
  // Without a key Firecrawl refuses many networks (VPNs, cloud hosts), so don't even try.
  if (!deps.configured) {
    deps.log?.("Luma import: FIRECRAWL_API_KEY is not set (app/.env.local).");
    return { status: 503, body: { error: "Luma import isn't set up on this server yet. Fill in the details yourself." } };
  }
  let json: unknown;
  try {
    json = await deps.scrape(url);
  } catch (e) {
    deps.log?.(`Luma import: Firecrawl failed for ${url}: ${String((e as Error)?.message ?? e).slice(0, 300)}`);
    return { status: 502, body: { error: "Couldn't read that Luma page right now. Try again, or fill in the details yourself." } };
  }
  const result = mapLuma(json);
  if (result.copied.length === 0) {
    return { status: 422, body: { error: "We couldn't find event details on that page. Check the link, or fill in the details yourself." } };
  }
  return { status: 200, body: result };
}
