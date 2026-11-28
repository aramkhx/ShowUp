// The door phone's own key for one event. The host points the event's scanner_key at it
// once (set_scanner_key + a small SOL top-up for fees); after that every check-in is signed
// here with no wallet pop-ups. Kept in IndexedDB; losing it only means setting up again.
import { Keypair } from "@solana/web3.js";

const storeKey = (eventPda: string) => `showup:scanner:${eventPda}`;

/** 0.01 SOL: about 2,000 check-in fees. */
export const SCANNER_TOP_UP_LAMPORTS = 10_000_000;
/** Below this the setup tops the key up again. */
export const SCANNER_MIN_LAMPORTS = 1_000_000;

export async function loadScannerKey(eventPda: string): Promise<Keypair | null> {
  try {
    const { get } = await import("idb-keyval");
    const secret = await get<Uint8Array>(storeKey(eventPda));
    return secret ? Keypair.fromSecretKey(secret) : null;
  } catch {
    return null;
  }
}

export async function getOrCreateScannerKey(eventPda: string): Promise<Keypair> {
  const existing = await loadScannerKey(eventPda);
  if (existing) return existing;
  const kp = Keypair.generate();
  const { set } = await import("idb-keyval");
  await set(storeKey(eventPda), kp.secretKey);
  return kp;
}

export async function forgetScannerKey(eventPda: string): Promise<void> {
  const { del } = await import("idb-keyval");
  await del(storeKey(eventPda));
}
