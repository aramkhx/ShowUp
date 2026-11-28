import bs58 from "bs58";
import nacl from "tweetnacl";
import { describe, expect, it, vi } from "vitest";
import { bytesSha256, checkImage, handleBanner, type BannerDeps, type BannerPayload } from "@/lib/api/banner";
import { buildWriteMessage, type SignedWrite } from "@/lib/auth/signedWrite";

const DOMAIN = "showup.test";
const NOW = 1_800_000_000;
const EVENT = "G7xsM32grkhuYSVtsMD7RUydoRQjkP2nW4TanfouZwAm";

/** A PNG header with the given size (image-size reads only the header). */
function png(w: number, h: number, pad = 0): Uint8Array {
  const b = new Uint8Array(33 + pad);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const dv = new DataView(b.buffer);
  dv.setUint32(16, w);
  dv.setUint32(20, h);
  return b;
}
const gif = () => new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0xb0, 0x04, 0xa3, 0x02, 0, 0, 0]);

async function signed(kp: nacl.SignKeyPair, payload: BannerPayload): Promise<SignedWrite<BannerPayload>> {
  const message = await buildWriteMessage(DOMAIN, "banner", EVENT, payload, NOW);
  return { wallet: bs58.encode(kp.publicKey), message, signature: bs58.encode(nacl.sign.detached(new TextEncoder().encode(message), kp.secretKey)), payload };
}

function deps(host: string | null, over: Partial<BannerDeps> = {}) {
  return {
    domain: DOMAIN,
    now: () => NOW,
    fetchEventHost: async () => host,
    fetchImage: vi.fn(async () => png(1600, 900)),
    store: vi.fn(async (_p: string, ext: string) => `https://x.supabase.co/storage/v1/object/public/banners/${EVENT}.${ext}`),
    ...over,
  };
}

describe("checkImage", () => {
  it("accepts a big enough PNG", () => expect(checkImage(png(1200, 675))).toEqual({ ok: true, ext: "png" }));
  it("rejects small images", () => expect(checkImage(png(1199, 675))).toMatchObject({ ok: false, error: expect.stringMatching(/1199×675/) }));
  it("rejects other types", () => expect(checkImage(gif())).toMatchObject({ ok: false }));
  it("rejects non-images", () => expect(checkImage(new TextEncoder().encode("hello"))).toMatchObject({ ok: false }));
  it("rejects files over 5 MB", () => expect(checkImage(png(2000, 2000, 5 * 1024 * 1024))).toMatchObject({ ok: false, error: expect.stringMatching(/5 MB/) }));
});

describe("handleBanner", () => {
  const host = nacl.sign.keyPair();
  const hostWallet = bs58.encode(host.publicKey);

  it("stores a valid upload from the host", async () => {
    const file = png(1600, 900);
    const d = deps(hostWallet);
    const res = await handleBanner(EVENT, await signed(host, { event: EVENT, sha256: await bytesSha256(file) }), file, d);
    expect(res.status).toBe(200);
    expect(d.store).toHaveBeenCalledWith(EVENT, "png", file);
  });

  it("rejects a non-host", async () => {
    const file = png(1600, 900);
    const stranger = nacl.sign.keyPair();
    const res = await handleBanner(EVENT, await signed(stranger, { event: EVENT, sha256: await bytesSha256(file) }), file, deps(hostWallet));
    expect(res.status).toBe(403);
  });

  it("rejects a file that differs from the signed hash", async () => {
    const signedFor = png(1600, 900);
    const sent = png(1601, 900);
    const res = await handleBanner(EVENT, await signed(host, { event: EVENT, sha256: await bytesSha256(signedFor) }), sent, deps(hostWallet));
    expect(res.status).toBe(401);
  });

  it("rejects too small, wrong type and too big", async () => {
    for (const file of [png(800, 600), gif(), png(2000, 2000, 5 * 1024 * 1024 + 1)]) {
      const res = await handleBanner(EVENT, await signed(host, { event: EVENT, sha256: await bytesSha256(file) }), file, deps(hostWallet));
      expect([400, 413]).toContain(res.status);
    }
  });

  it("imports a Luma cover by URL, but only from Luma", async () => {
    const d = deps(hostWallet);
    const ok = await handleBanner(EVENT, await signed(host, { event: EVENT, sourceUrl: "https://images.lumacdn.com/c.png" }), null, d);
    expect(ok.status).toBe(200);
    const bad = await handleBanner(EVENT, await signed(host, { event: EVENT, sourceUrl: "http://169.254.169.254/latest/meta-data" }), null, deps(hostWallet));
    expect(bad.status).toBe(400);
  });

  it("rejects a payload for another event", async () => {
    const file = png(1600, 900);
    const req = await signed(host, { event: "6UFugtyfinc2kFiaeKEGyDBgQmY1qH1pfoHAm5t8gyLa", sha256: await bytesSha256(file) });
    expect((await handleBanner(EVENT, req, file, deps(hostWallet))).status).toBe(400);
  });
});
