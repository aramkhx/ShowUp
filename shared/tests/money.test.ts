import { describe, expect, it } from "vitest";
import {
  projectedBonus,
  formatUsdc,
  parseUsdc,
  payout,
  showRate,
  splitForfeit,
  tierDeposit,
  tierFor,
  USDC,
} from "../src/money";

// Same cases as the Rust unit tests in program/programs/showup/src/math.rs.
describe("tierFor", () => {
  it("checks Trusted, Reliable, Flaky, New in that order", () => {
    expect(tierFor({ attended: 5, noShows: 0 })).toBe("trusted");
    expect(tierFor({ attended: 4, noShows: 1 })).toBe("reliable");
    expect(tierFor({ attended: 3, noShows: 0 })).toBe("reliable");
    expect(tierFor({ attended: 19, noShows: 2 })).toBe("reliable");
    expect(tierFor({ attended: 19, noShows: 1 })).toBe("trusted");
    expect(tierFor({ attended: 0, noShows: 1 })).toBe("new");
    expect(tierFor({ attended: 0, noShows: 2 })).toBe("flaky");
    expect(tierFor({ attended: 1, noShows: 1 })).toBe("new");
    expect(tierFor({ attended: 2, noShows: 0 })).toBe("new");
    expect(tierFor(null)).toBe("new");
  });
});

describe("tierDeposit", () => {
  it("locks 25 / 50 / 100 / 150 % of base, never below 1 unit", () => {
    const base = 5n * USDC;
    expect(tierDeposit(base, "trusted")).toBe(1_250_000n);
    expect(tierDeposit(base, "reliable")).toBe(2_500_000n);
    expect(tierDeposit(base, "new")).toBe(5_000_000n);
    expect(tierDeposit(base, "flaky")).toBe(7_500_000n);
    expect(tierDeposit(1n, "trusted")).toBe(1n);
  });
});

describe("settlement math (brief example: 10 x 5 USDC, 7 attend, 10% fee)", () => {
  it("splits the forfeit and pays each attendee 6.928571", () => {
    const { forfeited, fee, distributable } = splitForfeit(50n * USDC, 35n * USDC, 1000);
    expect(forfeited).toBe(15n * USDC);
    expect(fee).toBe(1_500_000n);
    expect(distributable).toBe(13_500_000n);
    expect(payout(5n * USDC, distributable, 35n * USDC)).toBe(6_928_571n);
  });

  it("takes no fee when nobody forfeits", () => {
    expect(splitForfeit(35n * USDC, 35n * USDC, 1000).fee).toBe(0n);
  });

  it("rejects impossible inputs", () => {
    expect(() => splitForfeit(1n, 2n, 1000)).toThrow();
    expect(() => payout(1n, 1n, 0n)).toThrow();
  });
});

describe("formatUsdc / parseUsdc", () => {
  it("rounds half up to 2 decimals", () => {
    expect(formatUsdc(6_928_571n)).toBe("6.93");
    expect(formatUsdc(2_500_000n)).toBe("2.50");
    expect(formatUsdc(0n)).toBe("0.00");
    expect(formatUsdc(3_375_000n)).toBe("3.38");
    expect(formatUsdc(500_000n, { sign: true })).toBe("+0.50");
    expect(formatUsdc(0n, { sign: true })).toBe("0.00");
    expect(formatUsdc(-2_500_000n)).toBe("−2.50");
  });

  it("parses user input into base units", () => {
    expect(parseUsdc("10")).toBe(10_000_000n);
    expect(parseUsdc("2.5")).toBe(2_500_000n);
    expect(parseUsdc("0,75")).toBe(750_000n);
    expect(parseUsdc("1.123456")).toBe(1_123_456n);
    expect(parseUsdc("1.1234567")).toBeNull();
    expect(parseUsdc("-1")).toBeNull();
    expect(parseUsdc("abc")).toBeNull();
  });
});

describe("showRate", () => {
  it("is a floored percent, null without history", () => {
    expect(showRate({ attended: 4, noShows: 0 })).toBe(100);
    expect(showRate({ attended: 2, noShows: 1 })).toBe(66);
    expect(showRate({ attended: 0, noShows: 0 })).toBeNull();
  });
});

describe("projectedBonus", () => {
  it("matches the design: 2.50 at a 10% fee, 1 in 4 don't come -> +0.75", () => {
    expect(projectedBonus(2_500_000n, 1000)).toBe(750_000n);
  });
  it("matches the real split for 4 x 2.50 with one no-show", () => {
    const forfeited = 2_500_000n;
    const fee = (forfeited * 1000n) / 10_000n;
    expect(projectedBonus(2_500_000n, 1000)).toBe(((forfeited - fee) * 2_500_000n) / 7_500_000n);
  });
  it("no fee: a third of the deposit", () => {
    expect(projectedBonus(3_000_000n, 0)).toBe(1_000_000n);
  });
});
