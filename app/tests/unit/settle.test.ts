import { describe, expect, it } from "vitest";
import { getsBack, planSettle, settleSteps, settleSummary, timeline, type SettleInput } from "@/lib/host/settle";

const NOW = 1_800_000_000;
const regs = (attended: number, registered: number): SettleInput["regs"] => [
  ...Array.from({ length: attended }, (_, i) => ({ attendee: `a${i}`, status: "attended" as const })),
  ...Array.from({ length: registered }, (_, i) => ({ attendee: `r${i}`, status: "registered" as const })),
];

describe("planSettle", () => {
  it("waits while check-in is open", () => {
    expect(planSettle({ status: "open", attendedCount: 1, checkinCloseTs: NOW, regs: regs(1, 1) }, NOW)).toEqual({ kind: "blocked", reason: "checkin-open" });
  });

  it("fresh finalized-to-be event: finalize, pay attendees, mark no-shows, close", () => {
    const p = planSettle({ status: "open", attendedCount: 2, checkinCloseTs: NOW - 1, regs: regs(2, 3) }, NOW);
    expect(p).toEqual({ kind: "run", finalize: true, claims: ["a0", "a1"], noShows: ["r0", "r1", "r2"], close: true });
  });

  it("half-resolved event only plans what's left (resumable)", () => {
    // Finalized already; a0 and r0 were resolved before the tab closed.
    const left = [{ attendee: "a1", status: "attended" as const }, { attendee: "r1", status: "registered" as const }];
    const p = planSettle({ status: "finalized", attendedCount: 2, checkinCloseTs: NOW - 99, regs: left }, NOW);
    expect(p).toEqual({ kind: "run", finalize: false, claims: ["a1"], noShows: ["r1"], close: true });
  });

  it("cancelled event: refund everyone (even people checked in), no no-shows", () => {
    const p = planSettle({ status: "cancelled", attendedCount: 1, checkinCloseTs: NOW + 999, regs: regs(1, 2) }, NOW);
    expect(p).toMatchObject({ finalize: false, claims: ["a0", "r0", "r1"], noShows: [] });
  });

  it("nobody attended: refund everyone through claim", () => {
    const p = planSettle({ status: "open", attendedCount: 0, checkinCloseTs: NOW - 1, regs: regs(0, 3) }, NOW);
    expect(p).toMatchObject({ finalize: true, claims: ["r0", "r1", "r2"], noShows: [] });
  });

  it("all resolved: close only", () => {
    expect(planSettle({ status: "finalized", attendedCount: 3, checkinCloseTs: NOW - 9, regs: [] }, NOW)).toEqual({
      kind: "run", finalize: false, claims: [], noShows: [], close: true,
    });
  });
});

describe("settleSteps", () => {
  it("batches claims by 3 and no-shows by 8, finalize first and close last", () => {
    const p = planSettle({ status: "open", attendedCount: 7, checkinCloseTs: NOW - 1, regs: regs(7, 9) }, NOW);
    if (p.kind !== "run") throw new Error("expected run");
    const steps = settleSteps(p);
    expect(steps.map((s) => s.kind)).toEqual(["finalize", "claim", "claim", "claim", "noShow", "noShow", "close"]);
    expect(steps.filter((s) => s.kind === "claim").map((s) => ("attendees" in s ? s.attendees.length : 0))).toEqual([3, 3, 1]);
  });
});

describe("settleSummary", () => {
  const base = { totalDeposits: 186_250_000n, attendedDeposits: 152_500_000n, attendedCount: 39, registeredCount: 48, feeBps: 1000, feeTaken: 0n, distributable: 0n, locked: true };

  it("previews finalize while open: fee only on forfeited deposits", () => {
    expect(settleSummary({ ...base, status: "open" })).toEqual({ refundAll: false, back: 152_500_000n, bonus: 30_375_000n, fee: 3_375_000n, came: 39, noShows: 9 });
  });

  it("uses the chain's numbers after finalize", () => {
    expect(settleSummary({ ...base, status: "finalized", feeTaken: 1n, distributable: 2n })).toMatchObject({ bonus: 2n, fee: 1n });
  });

  it("refunds everything when cancelled or nobody came", () => {
    expect(settleSummary({ ...base, status: "cancelled" })).toMatchObject({ refundAll: true, back: 186_250_000n, bonus: 0n, fee: 0n, noShows: 0 });
    expect(settleSummary({ ...base, status: "open", attendedCount: 0, attendedDeposits: 0n })).toMatchObject({ refundAll: true, back: 186_250_000n, noShows: 48 });
  });

  it("before check-in closes, nobody in yet is a preview, not a refund", () => {
    expect(settleSummary({ ...base, status: "open", attendedCount: 0, attendedDeposits: 0n, locked: false })).toMatchObject({ refundAll: false, back: 0n, fee: 18_625_000n });
  });
});

describe("timeline", () => {
  it("nothing done while check-in is open", () => {
    expect(timeline({ status: "open", checkinClosed: false, regs: regs(1, 1), refundAll: false })).toEqual({ locked: false, paid: false, marked: false });
  });
  it("totals locked once check-in closes, even before finalize", () => {
    expect(timeline({ status: "open", checkinClosed: true, regs: regs(1, 1), refundAll: false })).toMatchObject({ locked: true, paid: false });
  });
  it("paid and marked follow what's left on chain", () => {
    expect(timeline({ status: "finalized", checkinClosed: true, regs: regs(0, 2), refundAll: false })).toEqual({ locked: true, paid: true, marked: false });
    expect(timeline({ status: "finalized", checkinClosed: true, regs: [], refundAll: false })).toEqual({ locked: true, paid: true, marked: true });
  });
});

describe("getsBack", () => {
  const split = { refundAll: false, bonus: 30_375_000n };
  it("design numbers: 2.50 deposit of 152.50 attended gets 3.00 back (rounded)", () => {
    expect(getsBack({ status: "attended", deposit: 2_500_000n }, split, 152_500_000n, true)).toBe(2_997_950n);
  });
  it("no-shows get nothing; refunds get the deposit; unknown while check-in is open", () => {
    expect(getsBack({ status: "registered", deposit: 7_500_000n }, split, 152_500_000n, true)).toBe(0n);
    expect(getsBack({ status: "registered", deposit: 7_500_000n }, { refundAll: true, bonus: 0n }, 0n, true)).toBe(7_500_000n);
    expect(getsBack({ status: "attended", deposit: 2_500_000n }, split, 152_500_000n, false)).toBeNull();
  });
});
