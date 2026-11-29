// Ticket keys (brief: "Ticket key, works across devices").
// The wallet signs "ShowUp ticket key v1 | <app domain> | <event_pda>"; SHA-256 of the
// signature is a 32-byte seed; tweetnacl derives an ed25519 key pair from it. Only the
// public key goes on chain. Web and Android sign the same message with the same app domain,
// so both derive the same key. Caching is each app's job (IndexedDB / SecureStore).
import nacl from "tweetnacl";

export type SignMessage = (message: Uint8Array) => Promise<Uint8Array>;

export function ticketKeyMessage(domain: string, eventPda: string): string {
  return `ShowUp ticket key v1 | ${domain} | ${eventPda}`;
}

/** Deterministic: the same signature always gives the same key pair. */
export async function keyFromSignature(signature: Uint8Array): Promise<nacl.SignKeyPair> {
  const seed = new Uint8Array(await crypto.subtle.digest("SHA-256", signature as BufferSource));
  return nacl.sign.keyPair.fromSeed(seed);
}

export async function deriveTicketKey(signMessage: SignMessage, domain: string, eventPda: string): Promise<nacl.SignKeyPair> {
  const signature = await signMessage(new TextEncoder().encode(ticketKeyMessage(domain, eventPda)));
  return keyFromSignature(signature);
}

export type EnsureResult = { key: nacl.SignKeyPair; source: "cache" | "signature" | "rebound" };

/**
 * Gets the ticket key whose public half matches the Registration on chain:
 *   1. the cached key, if it matches (no wallet prompt);
 *   2. otherwise re-sign the ticket message (a new device) and use it if it matches;
 *   3. otherwise (a wallet that signs differently each time) generate a new key and
 *      rebind it on chain with update_ticket_key.
 * Side effects are passed in so this is unit-testable.
 */
export async function ensureTicketKey(deps: {
  onChainPubkey: Uint8Array;
  loadCached: () => Promise<nacl.SignKeyPair | null>;
  derive: () => Promise<nacl.SignKeyPair>;
  rebind: (newPubkey: Uint8Array) => Promise<void>;
  save: (key: nacl.SignKeyPair) => Promise<void>;
  random?: () => nacl.SignKeyPair;
}): Promise<EnsureResult> {
  const matches = (k: nacl.SignKeyPair) => equalBytes(k.publicKey, deps.onChainPubkey);
  const cached = await deps.loadCached();
  if (cached && matches(cached)) return { key: cached, source: "cache" };

  const derived = await deps.derive();
  if (matches(derived)) {
    await deps.save(derived);
    return { key: derived, source: "signature" };
  }

  const fresh = (deps.random ?? nacl.sign.keyPair)();
  await deps.rebind(fresh.publicKey);
  await deps.save(fresh);
  return { key: fresh, source: "rebound" };
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
