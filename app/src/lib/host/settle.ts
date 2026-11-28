import { splitForfeit } from "@/lib/money";

// "Settle everyone": finalize, claim for every attendee, mark every no-show, close.
// planSettle reads the current chain state and plans only what's left, so an interrupted
// settle (closed tab, failed batch) is finished by simply running it again.

export type SettleInput = {
  status: "open" | "finalized" | "cancelled";
  attendedCount: number;
  checkinCloseTs: number;
  /** Every Registration still open for the event. */
  regs: { attendee: string; status: "registered" | "attended" }[];
};

export type SettlePlan =
  | { kind: "blocked"; reason: "checkin-open" }
  | { kind: "run"; finalize: boolean; claims: string[]; noShows: string[]; close: true };

export function planSettle(input: SettleInput, nowSec: number): SettlePlan {
  if (input.status === "open" && nowSec <= input.checkinCloseTs) return { kind: "blocked", reason: "checkin-open" };
  const finalize = input.status === "open";
  // After finalize (or a cancel): if nobody attended (or it was cancelled) everyone is refunded
  // through claim; otherwise attendees claim and the rest are no-shows.
  const refundAll = input.status === "cancelled" || input.attendedCount === 0;
  const claims = refundAll ? input.regs.map((r) => r.attendee) : input.regs.filter((r) => r.status === "attended").map((r) => r.attendee);
  const noShows = refundAll ? [] : input.regs.filter((r) => r.status === "registered").map((r) => r.attendee);
  return { kind: "run", finalize, claims, noShows, close: true };
}

export const CLAIMS_PER_TX = 3; // each may create the attendee's USDC account
export const NO_SHOWS_PER_TX = 8;

export type Step = { kind: "finalize" } | { kind: "claim"; attendees: string[] } | { kind: "noShow"; attendees: string[] } | { kind: "close" };

/** Transaction-sized steps, in the order they must land. */
export function settleSteps(plan: Extract<SettlePlan, { kind: "run" }>): Step[] {
  const steps: Step[] = [];
  if (plan.finalize) steps.push({ kind: "finalize" });
  for (let i = 0; i < plan.claims.length; i += CLAIMS_PER_TX) steps.push({ kind: "claim", attendees: plan.claims.slice(i, i + CLAIMS_PER_TX) });
  for (let i = 0; i < plan.noShows.length; i += NO_SHOWS_PER_TX) steps.push({ kind: "noShow", attendees: plan.noShows.slice(i, i + NO_SHOWS_PER_TX) });
  steps.push({ kind: "close" });
  return steps;
}

/** The vault split shown on the settle card. Before finalize it previews what finalize will do. */
export function settleSummary(e: {
  status: SettleInput["status"];
  totalDeposits: bigint;
  attendedDeposits: bigint;
  attendedCount: number;
  registeredCount: number;
  feeBps: number;
  feeTaken: bigint;
  distributable: bigint;
  /** Check-in has closed. Before that, nobody-in-yet still previews a normal split. */
  locked: boolean;
}) {
  const refundAll = e.status === "cancelled" || (e.attendedCount === 0 && (e.locked || e.status !== "open"));
  const noShows = e.status === "cancelled" ? 0 : e.registeredCount - e.attendedCount;
  if (refundAll) return { refundAll, back: e.totalDeposits, bonus: 0n, fee: 0n, came: e.attendedCount, noShows };
  if (e.status === "finalized") {
    return { refundAll, back: e.attendedDeposits, bonus: e.distributable, fee: e.feeTaken, came: e.attendedCount, noShows };
  }
  const split = splitForfeit(e.totalDeposits, e.attendedDeposits, e.feeBps);
  return { refundAll, back: e.attendedDeposits, bonus: split.distributable, fee: split.fee, came: e.attendedCount, noShows };
}

/** The 4 timeline steps (design: host-dashboard.png), each done or not, from chain state. */
export function timeline(input: { status: SettleInput["status"]; checkinClosed: boolean; regs: SettleInput["regs"]; refundAll: boolean }) {
  const settling = input.status !== "open";
  const locked = settling || input.checkinClosed;
  const paidLeft = input.refundAll ? input.regs.length : input.regs.filter((r) => r.status === "attended").length;
  const markLeft = input.refundAll ? 0 : input.regs.filter((r) => r.status === "registered").length;
  return { locked, paid: settling && paidLeft === 0, marked: settling && markLeft === 0 };
}

/**
 * web-host.png "Gets back" column: what one attendee receives, or null while it isn't
 * known yet (check-in still open). Uses the same split as the settle card.
 */
export function getsBack(
  person: { status: "registered" | "attended"; deposit: bigint },
  s: { refundAll: boolean; bonus: bigint },
  attendedDeposits: bigint,
  locked: boolean,
): bigint | null {
  if (!locked) return null;
  if (s.refundAll) return person.deposit;
  if (person.status !== "attended") return 0n;
  return attendedDeposits > 0n ? person.deposit + (s.bonus * person.deposit) / attendedDeposits : person.deposit;
}
