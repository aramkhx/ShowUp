import nacl from "tweetnacl";
import { describe, expect, it } from "vitest";
import { USDC } from "@/lib/money";
import {
  depositExplanation,
  formatSol,
  REGISTRATION_SPACE,
  rsvpLamportsNeeded,
  rsvpShortfall,
  tierAdjustment,
  USER_PROFILE_SPACE,
  walletBrowseLink,
} from "@/lib/rsvp/rsvp";
import { deriveTicketKey, keyFromSignature, ticketKeyMessage } from "@/lib/ticket/key";

describe("rsvpShortfall", () => {
  const need = 3_000_000n; // lamports
  it("USDC short only", () => {
    expect(rsvpShortfall({ usdc: 800_000n, lamports: 420_000_000n, deposit: 2_500_000n, lamportsNeeded: need })).toEqual({
      usdcShort: 1_700_000n, // "1.70 USDC short" from not-enough-usdc.png
      solShort: 0n,
    });
  });
  it("SOL short only (enough USDC but no SOL for rent)", () => {
    expect(rsvpShortfall({ usdc: 10n * USDC, lamports: 1_000_000n, deposit: 2_500_000n, lamportsNeeded: need })).toEqual({
      usdcShort: 0n,
      solShort: 2_000_000n,
    });
  });
  it("both short (brand-new wallet)", () => {
    const s = rsvpShortfall({ usdc: 0n, lamports: 0n, deposit: 5n * USDC, lamportsNeeded: need });
    expect(s).toEqual({ usdcShort: 5n * USDC, solShort: need });
  });
  it("neither short, including exact amounts", () => {
    expect(rsvpShortfall({ usdc: 2_500_000n, lamports: need, deposit: 2_500_000n, lamportsNeeded: need })).toEqual({
      usdcShort: 0n,
      solShort: 0n,
    });
  });
  it("needs profile rent only on a first RSVP", () => {
    const rent = { registration: 1_740_000n, profile: 1_287_600n };
    expect(rsvpLamportsNeeded(rent, false) - rsvpLamportsNeeded(rent, true)).toBe(rent.profile);
  });
  it("account sizes match the program", () => {
    expect(REGISTRATION_SPACE).toBe(122);
    expect(USER_PROFILE_SPACE).toBe(57);
  });
});

describe("copy helpers", () => {
  it("formats SOL", () => {
    expect(formatSol(420_000_000n)).toBe("0.42");
    expect(formatSol(3_000_000n)).toBe("under 0.01");
    expect(formatSol(0n)).toBe("0.00");
  });
  it("explains the deposit like the event design", () => {
    expect(depositExplanation("reliable", 5n * USDC, { attended: 4, noShows: 0 })).toBe(
      "Half of 5.00, because you came to all 4 of your last events.",
    );
    expect(depositExplanation("trusted", 10n * USDC, { attended: 19, noShows: 1 })).toBe(
      "A quarter of 10.00, because you came to 19 of your last 20 events.",
    );
    expect(depositExplanation("new", 5n * USDC, null)).toMatch(/^The full 5.00/);
    expect(depositExplanation("flaky", 2n * USDC, { attended: 0, noShows: 2 })).toMatch(/^One and a half times 2.00/);
  });
  it("labels discounts and surcharges", () => {
    expect(tierAdjustment(5n * USDC, 2_500_000n)).toEqual({ label: "Your discount", amount: -2_500_000n });
    expect(tierAdjustment(2n * USDC, 3n * USDC)).toEqual({ label: "Your band adds", amount: USDC });
  });
  it("builds the documented wallet browse links", () => {
    expect(walletBrowseLink("phantom", "https://showup.app/e/abc", "https://showup.app")).toBe(
      "https://phantom.com/ul/browse/https%3A%2F%2Fshowup.app%2Fe%2Fabc?ref=https%3A%2F%2Fshowup.app",
    );
    expect(walletBrowseLink("solflare", "https://showup.app/", "https://showup.app")).toBe(
      "https://solflare.com/ul/v1/browse/https%3A%2F%2Fshowup.app%2F?ref=https%3A%2F%2Fshowup.app",
    );
  });
});

describe("ticket key", () => {
  it("uses the exact message format from the brief", () => {
    expect(ticketKeyMessage("showup.app", "EvT1")).toBe("ShowUp ticket key v1 | showup.app | EvT1");
  });
  it("is deterministic for the same signature and differs for another", async () => {
    const sig = new Uint8Array(64).fill(7);
    const a = await keyFromSignature(sig);
    const b = await keyFromSignature(sig);
    const c = await keyFromSignature(new Uint8Array(64).fill(8));
    expect(Buffer.from(a.publicKey).equals(Buffer.from(b.publicKey))).toBe(true);
    expect(Buffer.from(a.publicKey).equals(Buffer.from(c.publicKey))).toBe(false);
  });
  it("re-signing with the same wallet restores the same key (a new device)", async () => {
    const wallet = nacl.sign.keyPair();
    const signMessage = async (m: Uint8Array) => nacl.sign.detached(m, wallet.secretKey); // ed25519 is deterministic
    const k1 = await deriveTicketKey(signMessage, "showup.app", "EvT1");
    const k2 = await deriveTicketKey(signMessage, "showup.app", "EvT1");
    const other = await deriveTicketKey(signMessage, "showup.app", "EvT2");
    expect(Buffer.from(k1.publicKey).equals(Buffer.from(k2.publicKey))).toBe(true);
    expect(Buffer.from(k1.publicKey).equals(Buffer.from(other.publicKey))).toBe(false);
  });
});
