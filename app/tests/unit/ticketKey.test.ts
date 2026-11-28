import nacl from "tweetnacl";
import { describe, expect, it, vi } from "vitest";
import { ensureTicketKey } from "@/lib/ticket/key";

const kp = (n: number) => nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(n));

function deps(onChain: nacl.SignKeyPair, cached: nacl.SignKeyPair | null, derived: nacl.SignKeyPair) {
  return {
    onChainPubkey: onChain.publicKey,
    loadCached: vi.fn(async () => cached),
    derive: vi.fn(async () => derived),
    rebind: vi.fn(async () => undefined),
    save: vi.fn(async () => undefined),
    random: () => kp(9),
  };
}

describe("ensureTicketKey", () => {
  it("uses the cached key without asking the wallet", async () => {
    const d = deps(kp(1), kp(1), kp(2));
    const r = await ensureTicketKey(d);
    expect(r.source).toBe("cache");
    expect(d.derive).not.toHaveBeenCalled();
    expect(d.rebind).not.toHaveBeenCalled();
  });

  it("restores on a new device by re-signing (same wallet, same key)", async () => {
    const d = deps(kp(1), null, kp(1));
    const r = await ensureTicketKey(d);
    expect(r.source).toBe("signature");
    expect(d.save).toHaveBeenCalledWith(r.key);
    expect(d.rebind).not.toHaveBeenCalled();
  });

  it("ignores a stale cached key and re-signs", async () => {
    const d = deps(kp(1), kp(5), kp(1));
    expect((await ensureTicketKey(d)).source).toBe("signature");
  });

  it("rebinds a new key when the wallet signs differently each time", async () => {
    const d = deps(kp(1), null, kp(2));
    const r = await ensureTicketKey(d);
    expect(r.source).toBe("rebound");
    expect(d.rebind).toHaveBeenCalledWith(kp(9).publicKey);
    expect(Buffer.from(r.key.publicKey).equals(Buffer.from(kp(9).publicKey))).toBe(true);
    expect(d.save).toHaveBeenCalledWith(r.key);
  });

  it("doesn't save a new key if the rebind transaction fails", async () => {
    const d = deps(kp(1), null, kp(2));
    d.rebind.mockRejectedValueOnce(new Error("rejected"));
    await expect(ensureTicketKey(d)).rejects.toThrow("rejected");
    expect(d.save).not.toHaveBeenCalled();
  });
});
