// Rotating ticket codes (approved decision 8).
//   code    = "su1.<event b58>.<attendee b58>.<window>.<sig b58>"
//   window  = floor(unix_seconds / 15)
//   sig     = ed25519 over "ShowUp ticket v1|<event>|<attendee>|<window>" with the ticket key
// A scanner accepts a code when  window*15 - 30 <= now <= (window+1)*15 + 30,
// i.e. up to 30 s of clock skew either way. Pure and shared by the ticket and the scanner.
import bs58 from "bs58";
import nacl from "tweetnacl";

export const CODE_PREFIX = "su1";
export const WINDOW_SECONDS = 15;
export const SKEW_SECONDS = 30;

export const windowAt = (unixSec: number) => Math.floor(unixSec / WINDOW_SECONDS);

/** Seconds until the next code (1..15), for "New code in 12 s". */
export const secondsUntilNextWindow = (unixSec: number) => WINDOW_SECONDS - (Math.floor(unixSec) % WINDOW_SECONDS);

export function signedPayload(event: string, attendee: string, window: number): Uint8Array {
  return new TextEncoder().encode(`ShowUp ticket v1|${event}|${attendee}|${window}`);
}

export function encodeTicketCode(event: string, attendee: string, window: number, secretKey: Uint8Array): string {
  const sig = nacl.sign.detached(signedPayload(event, attendee, window), secretKey);
  return [CODE_PREFIX, event, attendee, String(window), bs58.encode(sig)].join(".");
}

export type DecodedCode = { event: string; attendee: string; window: number; sig: Uint8Array };

export function decodeTicketCode(code: string): DecodedCode | null {
  const parts = code.trim().split(".");
  if (parts.length !== 5 || parts[0] !== CODE_PREFIX) return null;
  const [, event, attendee, windowText, sigText] = parts;
  if (!/^\d{1,12}$/.test(windowText)) return null;
  try {
    if (bs58.decode(event).length !== 32 || bs58.decode(attendee).length !== 32) return null;
    const sig = bs58.decode(sigText);
    if (sig.length !== 64) return null;
    return { event, attendee, window: Number(windowText), sig };
  } catch {
    return null;
  }
}

export type CodeCheck = "ok" | "expired" | "early" | "bad_signature" | "wrong_event" | "malformed";

/**
 * Verifies a scanned code against the event being scanned and the Registration's
 * on-chain ticket_pubkey (base58). Order: shape, event, freshness, signature.
 */
export function verifyTicketCode(code: string, expectedEvent: string, ticketPubkey: string, nowSec: number): CodeCheck {
  const d = decodeTicketCode(code);
  if (!d) return "malformed";
  if (d.event !== expectedEvent) return "wrong_event";
  const start = d.window * WINDOW_SECONDS;
  if (nowSec > start + WINDOW_SECONDS + SKEW_SECONDS) return "expired";
  if (nowSec < start - SKEW_SECONDS) return "early";
  let pub: Uint8Array;
  try {
    pub = bs58.decode(ticketPubkey);
  } catch {
    return "bad_signature";
  }
  const ok = pub.length === 32 && nacl.sign.detached.verify(signedPayload(d.event, d.attendee, d.window), d.sig, pub);
  return ok ? "ok" : "bad_signature";
}

/** The attendee named inside a code (to look up their Registration), or null. */
export function attendeeOf(code: string): string | null {
  return decodeTicketCode(code)?.attendee ?? null;
}
