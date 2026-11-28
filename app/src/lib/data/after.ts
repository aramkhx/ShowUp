// After the event (after-event.png): what happened to the viewer's deposit, where the
// no-show money went, and whether their band changed. Pure; the screen loads the inputs.
import { tierFor, type Record, type Tier } from "@/lib/money";

export type Outcome = "attended" | "no_show" | "refund";

export type Summary = { fee: bigint; distributable: bigint; attendedCount: number; registeredCount: number };

export function noShowSplit(s: Summary) {
  return {
    noShows: s.registeredCount - s.attendedCount,
    forfeited: s.fee + s.distributable,
    toAttendees: s.distributable,
    toShowUp: s.fee,
    came: s.attendedCount,
  };
}

/**
 * The band before this event's result was recorded, given the record now. Only events that
 * counted toward reputation (verified host, deposit at or above the minimum) change it.
 */
export function tierChange(now: Record | null, outcome: Outcome, counted: boolean): { before: Tier; after: Tier } | null {
  if (!now || !counted || outcome === "refund") return null;
  const before: Record =
    outcome === "attended" ? { attended: now.attended - 1, noShows: now.noShows } : { attended: now.attended, noShows: now.noShows - 1 };
  if (before.attended < 0 || before.noShows < 0) return null;
  const b = tierFor(before);
  const a = tierFor(now);
  return a === b ? null : { before: b, after: a };
}

const ORDER: Tier[] = ["flaky", "new", "reliable", "trusted"];
export const isUpgrade = (c: { before: Tier; after: Tier }) => ORDER.indexOf(c.after) > ORDER.indexOf(c.before);

/** Bonuses earned: payouts above the deposit at events you came to. */
export function earned(rows: { outcome: Outcome; deposit: bigint; payout: bigint }[]): bigint {
  return rows.reduce((sum, r) => (r.outcome === "attended" ? sum + (r.payout - r.deposit) : sum), 0n);
}
