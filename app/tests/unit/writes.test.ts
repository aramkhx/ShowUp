import bs58 from "bs58";
import nacl from "tweetnacl";
import { describe, expect, it, vi } from "vitest";
import { handleEventWrite, handleProfileWrite, type EventWriteDeps } from "@/lib/api/writes";
import { buildWriteMessage, stableStringify, verifyWrite, type SignedWrite, type WriteKind } from "@/lib/auth/signedWrite";

const DOMAIN = "showup.test";
const NOW = 1_800_000_000;
const EVENT = "4vqUFwpoNCvv5XyS5A7m5P8VFBaEPCbbV1vmweHxaQit";

function keypair() {
  const kp = nacl.sign.keyPair();
  return { kp, wallet: bs58.encode(kp.publicKey) };
}

async function signed<P>(
  kp: nacl.SignKeyPair,
  kind: WriteKind,
  target: string,
  payload: P,
  opts: { ts?: number; domain?: string; signedPayload?: unknown } = {},
): Promise<SignedWrite<P>> {
  const message = await buildWriteMessage(opts.domain ?? DOMAIN, kind, target, opts.signedPayload ?? payload, opts.ts ?? NOW);
  const signature = bs58.encode(nacl.sign.detached(new TextEncoder().encode(message), kp.secretKey));
  return { wallet: bs58.encode(kp.publicKey), message, signature, payload };
}

const details = {
  title: "Anchor Night",
  description: "Write your first Solana program.",
  place: "Room 204",
  place_detail: "Engineering faculty",
  ends_at: "2026-12-10T21:00:00+00:00",
  poster_color: "blue",
};

describe("stableStringify", () => {
  it("sorts keys so equal payloads hash equally", () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: [3, { f: 4, e: 5 }] } })).toBe(
      stableStringify({ a: { c: [3, { e: 5, f: 4 }], d: 2 }, b: 1 }),
    );
    expect(stableStringify({ a: undefined, b: null })).toBe('{"b":null}');
  });
});

describe("verifyWrite", () => {
  const expectEvent = { domain: DOMAIN, kind: "event" as const, target: EVENT };

  it("accepts a valid signature", async () => {
    const { kp } = keypair();
    expect(await verifyWrite(await signed(kp, "event", EVENT, details), expectEvent, NOW)).toEqual({ ok: true });
  });

  it("rejects a tampered payload", async () => {
    const { kp } = keypair();
    const req = await signed(kp, "event", EVENT, { ...details, title: "Changed" }, { signedPayload: details });
    expect(await verifyWrite(req, expectEvent, NOW)).toMatchObject({ ok: false, reason: expect.stringMatching(/doesn't match/) });
  });

  it("rejects a different domain", async () => {
    const { kp } = keypair();
    const req = await signed(kp, "event", EVENT, details, { domain: "evil.example" });
    expect(await verifyWrite(req, expectEvent, NOW)).toMatchObject({ ok: false });
  });

  it("rejects a signature older than 5 minutes (and one from the future)", async () => {
    const { kp } = keypair();
    expect(await verifyWrite(await signed(kp, "event", EVENT, details, { ts: NOW - 300 }), expectEvent, NOW)).toEqual({ ok: true });
    expect(await verifyWrite(await signed(kp, "event", EVENT, details, { ts: NOW - 301 }), expectEvent, NOW)).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/expired/),
    });
    expect(await verifyWrite(await signed(kp, "event", EVENT, details, { ts: NOW + 301 }), expectEvent, NOW)).toMatchObject({ ok: false });
  });

  it("rejects a signature from another wallet", async () => {
    const a = keypair();
    const b = keypair();
    const req = { ...(await signed(a.kp, "event", EVENT, details)), wallet: b.wallet };
    expect(await verifyWrite(req, expectEvent, NOW)).toMatchObject({ ok: false, reason: "Bad signature" });
  });

  it("rejects a message signed for another kind or target", async () => {
    const { kp } = keypair();
    expect(await verifyWrite(await signed(kp, "profile", EVENT, details), expectEvent, NOW)).toMatchObject({ ok: false });
    expect(await verifyWrite(await signed(kp, "event", "OtherEvent", details), expectEvent, NOW)).toMatchObject({ ok: false });
  });
});

function eventDeps(host: string | null): EventWriteDeps & { upsertEvent: ReturnType<typeof vi.fn> } {
  return {
    domain: DOMAIN,
    now: () => NOW,
    fetchEventHost: async () => host,
    bannerUrlPrefix: "https://x.supabase.co/storage/v1/object/public/banners/",
    upsertEvent: vi.fn(async () => undefined),
  };
}

describe("handleEventWrite", () => {
  it("accepts_host", async () => {
    const { kp, wallet } = keypair();
    const deps = eventDeps(wallet);
    const res = await handleEventWrite(EVENT, await signed(kp, "event", EVENT, details), deps);
    expect(res.status).toBe(200);
    expect(deps.upsertEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event_pda: EVENT, host: wallet, title: "Anchor Night", banner_focus_y: 0.5 }),
    );
  });

  it("rejects_non_host", async () => {
    const host = keypair();
    const other = keypair();
    const deps = eventDeps(host.wallet);
    const res = await handleEventWrite(EVENT, await signed(other.kp, "event", EVENT, details), deps);
    expect(res.status).toBe(403);
    expect(deps.upsertEvent).not.toHaveBeenCalled();
  });

  it("rejects_missing_event", async () => {
    const { kp } = keypair();
    const deps = eventDeps(null);
    expect((await handleEventWrite(EVENT, await signed(kp, "event", EVENT, details), deps)).status).toBe(404);
  });

  it("rejects bad signatures before touching the chain", async () => {
    const { kp } = keypair();
    const deps = { ...eventDeps("x"), fetchEventHost: vi.fn(async () => "x") };
    const req = await signed(kp, "event", EVENT, details, { ts: NOW - 999 });
    expect((await handleEventWrite(EVENT, req, deps)).status).toBe(401);
    expect(deps.fetchEventHost).not.toHaveBeenCalled();
  });

  it("validates details and only accepts banners from our bucket", async () => {
    const { kp, wallet } = keypair();
    const deps = eventDeps(wallet);
    const empty = await signed(kp, "event", EVENT, { ...details, title: "" });
    expect((await handleEventWrite(EVENT, empty, deps)).status).toBe(400);
    const foreign = await signed(kp, "event", EVENT, { ...details, banner_url: "https://evil.example/x.jpg" });
    expect((await handleEventWrite(EVENT, foreign, deps)).status).toBe(400);
    const ours = await signed(kp, "event", EVENT, {
      ...details,
      banner_url: "https://x.supabase.co/storage/v1/object/public/banners/abc.jpg",
    });
    expect((await handleEventWrite(EVENT, ours, deps)).status).toBe(200);
  });

  it("rejects malformed bodies", async () => {
    expect((await handleEventWrite(EVENT, null, eventDeps("x"))).status).toBe(400);
    expect((await handleEventWrite(EVENT, { wallet: "x" }, eventDeps("x"))).status).toBe(400);
  });
});

describe("handleProfileWrite", () => {
  const deps = () => ({ domain: DOMAIN, now: () => NOW, upsertProfile: vi.fn(async () => undefined) });

  it("saves the signer's own name, trimmed", async () => {
    const { kp, wallet } = keypair();
    const d = deps();
    const res = await handleProfileWrite(await signed(kp, "profile", wallet, { display_name: "  Sara Mensah " }), d);
    expect(res.status).toBe(200);
    expect(d.upsertProfile).toHaveBeenCalledWith({ wallet, display_name: "Sara Mensah" });
  });

  it("can't set someone else's name", async () => {
    const me = keypair();
    const victim = keypair();
    const req = { ...(await signed(me.kp, "profile", victim.wallet, { display_name: "Gotcha" })), wallet: victim.wallet };
    const d = deps();
    expect((await handleProfileWrite(req, d)).status).toBe(401);
    expect(d.upsertProfile).not.toHaveBeenCalled();
  });

  it("rejects empty, too long or control-character names", async () => {
    const { kp, wallet } = keypair();
    for (const name of ["", "   ", "x".repeat(41), "bad\u0007name"]) {
      const res = await handleProfileWrite(await signed(kp, "profile", wallet, { display_name: name }), deps());
      expect(res.status, JSON.stringify(name)).toBe(400);
    }
  });
});
