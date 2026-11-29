// Ticket keys (brief: "Ticket key, works across devices").
// The wallet signs "ShowUp ticket key v1 | <app domain> | <event_pda>"; SHA-256 of the
// signature is a 32-byte seed; tweetnacl derives an ed25519 key pair from it. Only the
// public key goes on chain. The key pair is cached in IndexedDB per event + wallet.
import nacl from "tweetnacl";

import {
  deriveTicketKey,
  ensureTicketKey,
  keyFromSignature,
  ticketKeyMessage,
  type EnsureResult,
  type SignMessage,
} from "@showup/shared/ticket/key";

// Message, derivation and ensureTicketKey live in @showup/shared (the Android app derives the
// same key); this file adds the browser's IndexedDB cache.
export { deriveTicketKey, ensureTicketKey, keyFromSignature, ticketKeyMessage, type EnsureResult, type SignMessage };

const cacheKey = (eventPda: string, wallet: string) => `showup:ticket:${eventPda}:${wallet}`;

/** IndexedDB cache (browser only). Returns null when missing or unavailable. */
export async function loadCachedTicketKey(eventPda: string, wallet: string): Promise<nacl.SignKeyPair | null> {
  try {
    const { get } = await import("idb-keyval");
    const secret = await get<Uint8Array>(cacheKey(eventPda, wallet));
    return secret ? nacl.sign.keyPair.fromSecretKey(secret) : null;
  } catch {
    return null;
  }
}

export async function cacheTicketKey(eventPda: string, wallet: string, key: nacl.SignKeyPair): Promise<void> {
  try {
    const { set } = await import("idb-keyval");
    await set(cacheKey(eventPda, wallet), key.secretKey);
  } catch {
    /* private mode etc.: the key can always be re-derived by signing again */
  }
}

/** Signs to derive the key, caches it, and returns it (used at RSVP). */
export async function createTicketKey(
  signMessage: SignMessage,
  domain: string,
  eventPda: string,
  wallet: string,
): Promise<nacl.SignKeyPair> {
  const key = await deriveTicketKey(signMessage, domain, eventPda);
  await cacheTicketKey(eventPda, wallet, key);
  return key;
}
