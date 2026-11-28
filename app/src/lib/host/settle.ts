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

/** Which of the 4 timeline steps are done (design: host-dashboard.png). */
export function timeline(input: { status: SettleInput["status"]; checkinClosed: boolean; regsLeft: number; closed: boolean }) {
  const locked = input.status !== "open" || input.checkinClosed;
  const resolved = input.status !== "open" && input.regsLeft === 0;
  return { locked, paid: resolved, marked: resolved, closed: input.closed };
}
