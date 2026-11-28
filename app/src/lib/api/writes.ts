// The checks behind the write routes, with their dependencies passed in so they can be
// unit-tested without Supabase or an RPC.
import { z } from "zod";
import { verifyWrite, type SignedWrite } from "@/lib/auth/signedWrite";

export type HttpResult = { status: number; body: { [k: string]: unknown } };

const signedWriteSchema = z.object({
  wallet: z.string().min(32).max(44),
  message: z.string().max(400),
  signature: z.string().min(64).max(100),
  payload: z.unknown(),
});

const isoDate = z.iso.datetime({ offset: true });

export const eventDetailsSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(4000).default(""),
  place: z.string().trim().min(1).max(120),
  place_detail: z.string().trim().max(120).default(""),
  doors_at: isoDate.nullable().default(null),
  ends_at: isoDate,
  banner_url: z.url().nullable().default(null),
  banner_focus_y: z.number().min(0).max(1).default(0.5),
  poster_color: z.enum(["blue", "gold", "night"]),
  luma_url: z.url().nullable().default(null),
});
export type EventDetails = z.infer<typeof eventDetailsSchema>;

export const profileSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .refine((s) => !/[\u0000-\u001f\u007f]/.test(s), "No control characters"),
});
export type ProfilePayload = z.infer<typeof profileSchema>;

function parseSigned(raw: unknown): SignedWrite | HttpResult {
  const parsed = signedWriteSchema.safeParse(raw);
  if (!parsed.success) return { status: 400, body: { error: "Malformed request" } };
  return parsed.data as SignedWrite;
}

const isResult = (x: unknown): x is HttpResult => typeof x === "object" && x !== null && "status" in x;

export type EventWriteDeps = {
  domain: string;
  now: () => number;
  /** The on-chain Event's host (base58), or null if the account doesn't exist. */
  fetchEventHost: (eventPda: string) => Promise<string | null>;
  /** Only banner URLs under this prefix are accepted (our Supabase Storage bucket). */
  bannerUrlPrefix: string | null;
  upsertEvent: (row: EventDetails & { event_pda: string; host: string }) => Promise<void>;
};

/** PUT /api/events/[event]: signed by the wallet that is Event.host on chain. */
export async function handleEventWrite(eventPda: string, raw: unknown, deps: EventWriteDeps): Promise<HttpResult> {
  const req = parseSigned(raw);
  if (isResult(req)) return req;

  const v = await verifyWrite(req, { domain: deps.domain, kind: "event", target: eventPda }, deps.now());
  if (!v.ok) return { status: 401, body: { error: v.reason } };

  const host = await deps.fetchEventHost(eventPda);
  if (!host) return { status: 404, body: { error: "This event isn't on chain yet. Wait for it to confirm." } };
  if (host !== req.wallet) return { status: 403, body: { error: "Only the event's host can edit it" } };

  const details = eventDetailsSchema.safeParse(req.payload);
  if (!details.success) return { status: 400, body: { error: "Check the event details", issues: details.error.issues } };
  const banner = details.data.banner_url;
  if (banner && (!deps.bannerUrlPrefix || !banner.startsWith(deps.bannerUrlPrefix))) {
    return { status: 400, body: { error: "Banners must be uploaded through ShowUp" } };
  }

  await deps.upsertEvent({ ...details.data, event_pda: eventPda, host });
  return { status: 200, body: { ok: true } };
}

export type ProfileWriteDeps = {
  domain: string;
  now: () => number;
  upsertProfile: (row: { wallet: string; display_name: string }) => Promise<void>;
};

/** PUT /api/profile: a wallet sets its own display name. */
export async function handleProfileWrite(raw: unknown, deps: ProfileWriteDeps): Promise<HttpResult> {
  const req = parseSigned(raw);
  if (isResult(req)) return req;

  const v = await verifyWrite(req, { domain: deps.domain, kind: "profile", target: req.wallet }, deps.now());
  if (!v.ok) return { status: 401, body: { error: v.reason } };

  const p = profileSchema.safeParse(req.payload);
  if (!p.success) return { status: 400, body: { error: "Names are 1 to 40 characters" } };

  await deps.upsertProfile({ wallet: req.wallet, display_name: p.data.display_name });
  return { status: 200, body: { ok: true, display_name: p.data.display_name } };
}
