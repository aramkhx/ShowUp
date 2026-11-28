import { describe, expect, it, vi } from "vitest";
import { FAUCET_AMOUNT, handleFaucet, type FaucetDeps } from "@/lib/api/faucet";

const WALLET = "4sA5hDBv2jaU43E147SbzSgEEZ4fhqCr9wR4kLY7Mv29";
const NOW = 1_800_000_000;

function deps(over: Partial<FaucetDeps> = {}) {
  const d = {
    cluster: "devnet",
    now: () => NOW,
    lastClaim: vi.fn(async () => null as number | null),
    recordClaim: vi.fn(async () => undefined),
    mint: vi.fn(async () => "sig123"),
    ...over,
  };
  return d;
}

describe("handleFaucet", () => {
  it("rejects_on_mainnet", async () => {
    const d = deps({ cluster: "mainnet-beta" });
    expect((await handleFaucet({ wallet: WALLET }, d)).status).toBe(404);
    expect(d.mint).not.toHaveBeenCalled();
  });

  it("mints_once and records the claim", async () => {
    const mint = vi.fn(async () => "sig123");
    const d = deps({ mint });
    const res = await handleFaucet({ wallet: WALLET }, d);
    expect(res.status).toBe(200);
    expect(mint).toHaveBeenCalledTimes(1);
    expect((mint.mock.calls[0] as unknown[])[1]).toBe(FAUCET_AMOUNT);
    expect(d.recordClaim).toHaveBeenCalledWith(WALLET, NOW);
  });

  it("rejects_within_hour, says when to come back, allows after", async () => {
    const recent = deps({ lastClaim: vi.fn(async () => NOW - 3000) });
    const res = await handleFaucet({ wallet: WALLET }, recent);
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(/Try again in 10 minutes/);
    expect(recent.mint).not.toHaveBeenCalled();

    const later = deps({ lastClaim: vi.fn(async () => NOW - 3600) });
    expect((await handleFaucet({ wallet: WALLET }, later)).status).toBe(200);
  });

  it("rejects bad addresses", async () => {
    for (const body of [null, {}, { wallet: 12 }, { wallet: "not-a-key" }]) {
      expect((await handleFaucet(body, deps())).status).toBe(400);
    }
  });

  it("doesn't record a claim when minting fails", async () => {
    const d = deps({ mint: vi.fn(async () => Promise.reject(new Error("rpc down"))) });
    await expect(handleFaucet({ wallet: WALLET }, d)).rejects.toThrow();
    expect(d.recordClaim).not.toHaveBeenCalled();
  });
});
