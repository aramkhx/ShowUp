import Firecrawl from "firecrawl";
import type { NextRequest } from "next/server";
import { handleLuma, LUMA_PROMPT, lumaSchema } from "@/lib/api/luma";

/** POST { url }: prefill the create form from a Luma event page (Firecrawl v2 JSON mode). */
export async function POST(req: NextRequest) {
  const raw = await req.json().catch(() => null);
  // Server-only key (app/.env.local). Firecrawl refuses many networks without one.
  const apiKey = process.env.FIRECRAWL_API_KEY || null;
  const firecrawl = new Firecrawl({ apiKey, timeoutMs: 60_000 });
  const result = await handleLuma(raw, {
    configured: Boolean(apiKey),
    log: (message) => console.error(message),
    scrape: async (url) => {
      const doc = await firecrawl.scrape(url, {
        formats: [{ type: "json", schema: lumaSchema, prompt: LUMA_PROMPT }],
        onlyMainContent: false,
      });
      return doc.json;
    },
  });
  return Response.json(result.body, { status: result.status });
}
