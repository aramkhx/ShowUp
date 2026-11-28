// RSVP helpers: shortfall checks, deposit copy, deep links. Pure, unit-tested.
import { formatUsdc, TIER_LABEL, type Record, type Tier } from "@/lib/money";

/** Account sizes (8-byte discriminator + fields), from program/state.rs. */
export const REGISTRATION_SPACE = 8 + 32 + 32 + 8 + 32 + 1 + 8 + 1; // 122
export const USER_PROFILE_SPACE = 8 + 32 + 4 + 4 + 8 + 1; // 57
/** Base fee for a couple of signatures, with headroom for priority fees. */
export const FEE_BUFFER_LAMPORTS = 20_000n;

/**
 * SOL needed to RSVP: rent for the Registration (refunded when it closes), rent for the
 * reputation profile on a first RSVP, and the network fee.
 */
export function rsvpLamportsNeeded(rent: { registration: bigint; profile: bigint }, hasProfile: boolean): bigint {
  return rent.registration + (hasProfile ? 0n : rent.profile) + FEE_BUFFER_LAMPORTS;
}

export type Shortfall = { usdcShort: bigint; solShort: bigint };

/** How much USDC (base units) and SOL (lamports) the wallet is missing for this RSVP. */
export function rsvpShortfall(input: {
  usdc: bigint;
  lamports: bigint;
  deposit: bigint;
  lamportsNeeded: bigint;
}): Shortfall {
  const usdcShort = input.deposit > input.usdc ? input.deposit - input.usdc : 0n;
  const solShort = input.lamportsNeeded > input.lamports ? input.lamportsNeeded - input.lamports : 0n;
  return { usdcShort, solShort };
}

export const LAMPORTS_PER_SOL = 1_000_000_000n;

/** Lamports to "0.42" (2 decimals, rounded half up; never "0.00" for a positive amount). */
export function formatSol(lamports: bigint): string {
  const cents = (lamports + 5_000_000n) / 10_000_000n;
  if (cents === 0n && lamports > 0n) return "under 0.01";
  return `${cents / 100n}.${(cents % 100n).toString().padStart(2, "0")}`;
}

const PCT_WORDS: { [t in Tier]: string } = {
  trusted: "A quarter of",
  reliable: "Half of",
  new: "The full",
  flaky: "One and a half times",
};

/** The line under "You lock": why this wallet's deposit is what it is. */
export function depositExplanation(tier: Tier, base: bigint, record: Record | null): string {
  const baseText = formatUsdc(base);
  const total = record ? record.attended + record.noShows : 0;
  if (tier === "new") {
    return total === 0
      ? `The full ${baseText}: you're new here. Show up a few times and it drops.`
      : `The full ${baseText}. Come to a few more events and it drops.`;
  }
  const came =
    record && record.noShows === 0
      ? `you came to all ${record.attended} of your last events`
      : `you came to ${record?.attended ?? 0} of your last ${total} events`;
  return `${PCT_WORDS[tier]} ${baseText}, because ${came}.`;
}

/** The discount (negative) or surcharge (positive) vs the base, for the confirm sheet. */
export function tierAdjustment(base: bigint, deposit: bigint): { label: string; amount: bigint } {
  return deposit <= base ? { label: "Your discount", amount: deposit - base } : { label: "Your band adds", amount: deposit - base };
}

export function tierName(t: Tier): string {
  return TIER_LABEL[t];
}

/** Wallet "browse" deep links (open the current page inside the wallet's browser). */
export function walletBrowseLink(wallet: "phantom" | "solflare", pageUrl: string, origin: string): string {
  const url = encodeURIComponent(pageUrl);
  const ref = encodeURIComponent(origin);
  return wallet === "phantom"
    ? `https://phantom.com/ul/browse/${url}?ref=${ref}`
    : `https://solflare.com/ul/v1/browse/${url}?ref=${ref}`;
}
