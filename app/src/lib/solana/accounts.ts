// Typed account fetchers.
import type { PublicKey } from "@solana/web3.js";
import { configPda, hostPda, profilePda, regPda } from "@/lib/solana/pdas";
import { getReadonlyProgram, type ShowupProgram } from "@/lib/solana/program";

type Accounts = ShowupProgram["account"];
export type ConfigAccount = Awaited<ReturnType<Accounts["config"]["fetch"]>>;
export type HostProfileAccount = Awaited<ReturnType<Accounts["hostProfile"]["fetch"]>>;
export type EventAccount = Awaited<ReturnType<Accounts["event"]["fetch"]>>;
export type RegistrationAccount = Awaited<ReturnType<Accounts["registration"]["fetch"]>>;
export type UserProfileAccount = Awaited<ReturnType<Accounts["userProfile"]["fetch"]>>;

/** Byte offset of Registration.event: 8-byte discriminator + attendee (32). */
export const REGISTRATION_EVENT_OFFSET = 40;
/** Byte offset of Event.host: right after the 8-byte discriminator. */
export const EVENT_HOST_OFFSET = 8;

export const fetchConfig = (p = getReadonlyProgram()) => p.account.config.fetch(configPda());

export const fetchEvent = (event: PublicKey, p = getReadonlyProgram()) =>
  p.account.event.fetchNullable(event);

export const fetchEvents = (events: PublicKey[], p = getReadonlyProgram()) =>
  p.account.event.fetchMultiple(events);

export const fetchHostProfile = (host: PublicKey, p = getReadonlyProgram()) =>
  p.account.hostProfile.fetchNullable(hostPda(host));

export const fetchProfile = (user: PublicKey, p = getReadonlyProgram()) =>
  p.account.userProfile.fetchNullable(profilePda(user));

export const fetchRegistration = (event: PublicKey, attendee: PublicKey, p = getReadonlyProgram()) =>
  p.account.registration.fetchNullable(regPda(event, attendee));

/** Every open RSVP for one event (one getProgramAccounts call). */
export async function fetchRegistrationsForEvent(event: PublicKey, p = getReadonlyProgram()) {
  return p.account.registration.all([
    { memcmp: { offset: REGISTRATION_EVENT_OFFSET, bytes: event.toBase58() } },
  ]);
}

/** Every RSVP a wallet still has open (memcmp on Registration.attendee at offset 8). */
export async function fetchRegistrationsForAttendee(attendee: PublicKey, p = getReadonlyProgram()) {
  return p.account.registration.all([{ memcmp: { offset: 8, bytes: attendee.toBase58() } }]);
}

/** Events still on chain that this host created. */
export async function fetchEventsForHost(host: PublicKey, p = getReadonlyProgram()) {
  return p.account.event.all([{ memcmp: { offset: EVENT_HOST_OFFSET, bytes: host.toBase58() } }]);
}

export function statusOf(e: Pick<EventAccount, "status">): "open" | "finalized" | "cancelled" {
  if ("finalized" in e.status) return "finalized";
  if ("cancelled" in e.status) return "cancelled";
  return "open";
}

export function regStatusOf(r: Pick<RegistrationAccount, "status">): "registered" | "attended" {
  return "attended" in r.status ? "attended" : "registered";
}
