// PDA derivations, same seeds as program/programs/showup/src/constants.rs.
import { PublicKey } from "@solana/web3.js";
import { env } from "@/lib/env";

const enc = new TextEncoder();

function pda(seeds: Uint8Array[], programId: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(seeds, programId)[0];
}

export function u64le(n: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, n, true);
  return out;
}

export const configPda = (programId = env.programId) => pda([enc.encode("config")], programId);

export const hostPda = (host: PublicKey, programId = env.programId) =>
  pda([enc.encode("host"), host.toBytes()], programId);

export const eventPda = (host: PublicKey, eventId: bigint, programId = env.programId) =>
  pda([enc.encode("event"), host.toBytes(), u64le(eventId)], programId);

export const vaultPda = (event: PublicKey, programId = env.programId) =>
  pda([enc.encode("vault"), event.toBytes()], programId);

export const regPda = (event: PublicKey, attendee: PublicKey, programId = env.programId) =>
  pda([enc.encode("reg"), event.toBytes(), attendee.toBytes()], programId);

export const profilePda = (user: PublicKey, programId = env.programId) =>
  pda([enc.encode("profile"), user.toBytes()], programId);

/** Random u64 event id. */
export function randomEventId(): bigint {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return new DataView(b.buffer).getBigUint64(0, true);
}
