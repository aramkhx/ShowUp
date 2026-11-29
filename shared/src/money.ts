// Mirrors program/programs/showup/src/math.rs exactly: bigint base units (6 decimals),
// integer comparisons, floor division. Never use floats for money.

export const USDC_DECIMALS = 6;
export const USDC = 1_000_000n;
export const BPS = 10_000n;

export type Tier = "trusted" | "reliable" | "new" | "flaky";
export type Record = { attended: number; noShows: number };

export const TIER_PCT: { [t in Tier]: bigint } = {
  trusted: 25n,
  reliable: 50n,
  new: 100n,
  flaky: 150n,
};

export const TIER_LABEL: { [t in Tier]: string } = {
  trusted: "Trusted",
  reliable: "Reliable",
  new: "New",
  flaky: "Flaky",
};

/** Tier from a wallet's record, checked in order Trusted, Reliable, Flaky, New. */
export function tierFor(p: Record | null | undefined): Tier {
  if (!p) return "new";
  const a = BigInt(p.attended);
  const total = a + BigInt(p.noShows);
  if (a >= 5n && a * 100n >= 95n * total) return "trusted";
  if (a >= 3n && a * 100n >= 80n * total) return "reliable";
  if (total >= 2n && a * 100n < 50n * total) return "flaky";
  return "new";
}

/** base * pct / 100, floored, never below 1 base unit (same as the program). */
export function tierDeposit(base: bigint, tier: Tier): bigint {
  const d = (base * TIER_PCT[tier]) / 100n;
  return d < 1n ? 1n : d;
}

/** Split at finalize: fee on forfeited deposits only. */
export function splitForfeit(
  total: bigint,
  attended: bigint,
  feeBps: number,
): { forfeited: bigint; fee: bigint; distributable: bigint } {
  const forfeited = total - attended;
  if (forfeited < 0n) throw new Error("attended deposits exceed total deposits");
  const fee = (forfeited * BigInt(feeBps)) / BPS;
  return { forfeited, fee, distributable: forfeited - fee };
}

/** deposit + distributable * deposit / attendedDeposits, floored. */
export function payout(deposit: bigint, distributable: bigint, attendedDeposits: bigint): bigint {
  if (attendedDeposits <= 0n) throw new Error("no attended deposits");
  return deposit + (distributable * deposit) / attendedDeposits;
}

/**
 * Base units to a 2-decimal string, rounded half up: 6_928_571n -> "6.93".
 * With `sign`, positive values get a "+" (for payouts like "+0.50").
 */
export function formatUsdc(base: bigint, opts: { sign?: boolean } = {}): string {
  const neg = base < 0n;
  const abs = neg ? -base : base;
  const cents = (abs + 5_000n) / 10_000n;
  const whole = cents / 100n;
  const frac = (cents % 100n).toString().padStart(2, "0");
  const body = `${whole}.${frac}`;
  if (neg) return `−${body}`;
  return opts.sign && cents > 0n ? `+${body}` : body;
}

/** "2.50" -> 2_500_000n. Accepts up to 6 decimals; returns null for anything else. */
export function parseUsdc(input: string): bigint | null {
  const m = /^\s*(\d{1,12})(?:[.,](\d{0,6}))?\s*$/.exec(input);
  if (!m) return null;
  const frac = (m[2] ?? "").padEnd(6, "0");
  return BigInt(m[1]) * USDC + BigInt(frac);
}

/** Show rate in whole percent, or null with no history. */
export function showRate(p: Record | null | undefined): number | null {
  if (!p) return null;
  const total = p.attended + p.noShows;
  return total === 0 ? null : Math.floor((p.attended * 100) / total);
}

/**
 * web-event.png "+0.75 if 1 in 4 don't come": the bonus on `deposit` when a quarter of all
 * deposits are forfeited. Share = deposit × (forfeited − fee) / attended = deposit × (1 − fee) / 3.
 */
export function projectedBonus(deposit: bigint, feeBps: number): bigint {
  return (deposit * (BPS - BigInt(feeBps))) / (3n * BPS);
}
