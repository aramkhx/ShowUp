// PDA derivations (seeds in @showup/shared), defaulting to this app's program id.
import type { PublicKey } from "@solana/web3.js";
import * as shared from "@showup/shared/pdas";
import { env } from "@/lib/env";

export { u64le } from "@showup/shared/pdas";

export const configPda = (programId = env.programId) => shared.configPda(programId);
export const hostPda = (host: PublicKey, programId = env.programId) => shared.hostPda(host, programId);
export const eventPda = (host: PublicKey, eventId: bigint, programId = env.programId) => shared.eventPda(host, eventId, programId);
export const vaultPda = (event: PublicKey, programId = env.programId) => shared.vaultPda(event, programId);
export const regPda = (event: PublicKey, attendee: PublicKey, programId = env.programId) => shared.regPda(event, attendee, programId);
export const profilePda = (user: PublicKey, programId = env.programId) => shared.profilePda(user, programId);

/** Random u64 event id. */
export function randomEventId(): bigint {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return new DataView(b.buffer).getBigUint64(0, true);
}
