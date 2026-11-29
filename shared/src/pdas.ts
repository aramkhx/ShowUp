// PDA derivations, same seeds as program/programs/showup/src/constants.rs. The program id is
// passed in: the web app and the Android app each read it from their own env.
import { PublicKey } from "@solana/web3.js";

const enc = new TextEncoder();

function pda(seeds: Uint8Array[], programId: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(seeds, programId)[0];
}

export function u64le(n: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, n, true);
  return out;
}

export const configPda = (programId: PublicKey) => pda([enc.encode("config")], programId);
export const hostPda = (host: PublicKey, programId: PublicKey) => pda([enc.encode("host"), host.toBytes()], programId);
export const eventPda = (host: PublicKey, eventId: bigint, programId: PublicKey) =>
  pda([enc.encode("event"), host.toBytes(), u64le(eventId)], programId);
export const vaultPda = (event: PublicKey, programId: PublicKey) => pda([enc.encode("vault"), event.toBytes()], programId);
export const regPda = (event: PublicKey, attendee: PublicKey, programId: PublicKey) =>
  pda([enc.encode("reg"), event.toBytes(), attendee.toBytes()], programId);
export const profilePda = (user: PublicKey, programId: PublicKey) => pda([enc.encode("profile"), user.toBytes()], programId);

/** Byte offset of Registration.event: 8-byte discriminator + attendee (32). */
export const REGISTRATION_EVENT_OFFSET = 40;
/** Byte offset of Registration.attendee: right after the discriminator. */
export const REGISTRATION_ATTENDEE_OFFSET = 8;
