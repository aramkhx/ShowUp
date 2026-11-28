import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import { describe, expect, it } from "vitest";
import { resultLine, splitTickets, type TicketView } from "@/lib/data/tickets";

const NOW = 1_800_000_000;
function t(id: number, status: "open" | "finalized" | "cancelled", start: number, close: number): TicketView {
  const pda = new PublicKey(new Uint8Array(32).fill(id));
  return {
    pda,
    reg: { deposit: new BN(1) } as unknown as TicketView["reg"],
    chain: { status: { [status]: {} }, startTs: new BN(start), checkinCloseTs: new BN(close) } as unknown as TicketView["chain"],
    details: null,
  };
}

describe("splitTickets", () => {
  it("upcoming = open and check-in not closed (soonest first); the rest wait to be settled", () => {
    const later = t(1, "open", NOW + 900, NOW + 1000);
    const soon = t(2, "open", NOW + 100, NOW + 200);
    const live = t(3, "open", NOW - 600, NOW + 60); // started, check-in still open
    const ended = t(4, "open", NOW - 900, NOW - 1); // not finalized yet
    const cancelled = t(5, "cancelled", NOW + 500, NOW + 600);
    const done = t(6, "finalized", NOW - 5000, NOW - 4000);
    const { upcoming, waiting } = splitTickets([later, soon, live, ended, cancelled, done], NOW);
    expect(upcoming.map((x) => x.pda)).toEqual([live.pda, soon.pda, later.pda]);
    expect(new Set(waiting.map((x) => x.pda.toBase58()))).toEqual(new Set([ended, cancelled, done].map((x) => x.pda.toBase58())));
  });
});

describe("resultLine", () => {
  const base = { event_pda: "x", at: null, title: "T" };
  it("labels outcomes like the tickets design", () => {
    expect(resultLine({ ...base, outcome: "attended", deposit: 2_500_000n, payout: 2_700_000n })).toEqual({ text: "you came", delta: 200_000n });
    expect(resultLine({ ...base, outcome: "attended", deposit: 2_500_000n, payout: 2_500_000n })).toEqual({ text: "everyone came", delta: 0n });
    expect(resultLine({ ...base, outcome: "no_show", deposit: 2_500_000n, payout: 0n })).toEqual({ text: "you didn't come", delta: -2_500_000n });
    expect(resultLine({ ...base, outcome: "refund", deposit: 2_500_000n, payout: 2_500_000n })).toEqual({ text: "refunded", delta: 0n });
  });
});
