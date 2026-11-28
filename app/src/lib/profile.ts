// Saving a display name: a signed write to /api/profile (shared by the your-name sheet
// and Profile settings).
import type { PublicKey } from "@solana/web3.js";
import { sendSignedWrite } from "@/lib/auth/signedWrite";
import { env } from "@/lib/env";

export async function saveDisplayName(wallet: PublicKey, signMessage: (m: Uint8Array) => Promise<Uint8Array>, name: string): Promise<void> {
  const res = await sendSignedWrite("/api/profile", {
    domain: env.appDomain,
    kind: "profile",
    target: wallet.toBase58(),
    wallet: wallet.toBase58(),
    payload: { display_name: name.trim() },
    signMessage,
  });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't save the name.");
}

/** Friendly message for a failed save. */
export function saveNameError(e: unknown): string {
  const msg = String((e as Error)?.message ?? e);
  return /reject|cancel|denied/i.test(msg) ? "You closed the request in your wallet. Nothing was saved." : msg;
}
