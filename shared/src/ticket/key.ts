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
