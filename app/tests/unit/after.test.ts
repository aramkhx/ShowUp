import { describe, expect, it } from "vitest";
import { earned, isUpgrade, noShowSplit, tierChange } from "@/lib/data/after";

describe("after the event", () => {
  it("splits the no-show money (design: 9 of 48 left 33.75)", () => {
    expect(noShowSplit({ fee: 3_375_000n, distributable: 30_375_000n, attendedCount: 39, registeredCount: 48 })).toEqual({
      noShows: 9, forfeited: 33_750_000n, toAttendees: 30_375_000n, toShowUp: 3_375_000n, came: 39,
    });
  });

  it("5 of 5 now: this event made them Trusted", () => {
    const c = tierChange({ attended: 5, noShows: 0 }, "attended", true);
    expect(c).toEqual({ before: "reliable", after: "trusted" });
    expect(isUpgrade(c!)).toBe(true);
  });

  it("no change when the band stays the same, the event didn't count, or it was a refund", () => {
    expect(tierChange({ attended: 7, noShows: 0 }, "attended", true)).toBeNull();
    expect(tierChange({ attended: 5, noShows: 0 }, "attended", false)).toBeNull();
    expect(tierChange({ attended: 5, noShows: 0 }, "refund", true)).toBeNull();
  });

  it("a no-show can drop a band", () => {
    const c = tierChange({ attended: 5, noShows: 1 }, "no_show", true);
    expect(c).toEqual({ before: "trusted", after: "reliable" });
    expect(isUpgrade(c!)).toBe(false);
  });

  it("an impossible record (result older than the profile) shows nothing", () => {
    expect(tierChange({ attended: 0, noShows: 0 }, "attended", true)).toBeNull();
  });

  it("USDC earned counts only bonuses at events you came to", () => {
    expect(
      earned([
        { outcome: "attended", deposit: 2_000_000n, payout: 2_900_000n },
        { outcome: "no_show", deposit: 5_000_000n, payout: 0n },
        { outcome: "refund", deposit: 1_000_000n, payout: 1_000_000n },
        { outcome: "attended", deposit: 2_500_000n, payout: 2_500_000n },
      ]),
    ).toBe(900_000n);
  });
});
