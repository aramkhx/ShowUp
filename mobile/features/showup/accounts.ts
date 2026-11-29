// Typed reads of ShowUp accounts on devnet, the same queries the web app makes.
import type { PublicKey } from '@solana/web3.js'
import { REGISTRATION_ATTENDEE_OFFSET, regPda } from '@showup/shared/pdas'
import { showup } from '@/constants/showup'
import { getReadonlyProgram, type ShowupProgram } from './program'

type Accounts = ShowupProgram['account']
export type EventAccount = Awaited<ReturnType<Accounts['event']['fetch']>>
export type RegistrationAccount = Awaited<ReturnType<Accounts['registration']['fetch']>>

export const fetchEvents = (events: PublicKey[]) => getReadonlyProgram().account.event.fetchMultiple(events)

export const fetchEvent = (event: PublicKey) => getReadonlyProgram().account.event.fetchNullable(event)

export const fetchRegistration = (event: PublicKey, attendee: PublicKey) =>
  getReadonlyProgram().account.registration.fetchNullable(regPda(event, attendee, showup.programId))

/** Every RSVP a wallet still has open (memcmp on Registration.attendee). */
export const fetchRegistrationsForAttendee = (attendee: PublicKey) =>
  getReadonlyProgram().account.registration.all([
    { memcmp: { offset: REGISTRATION_ATTENDEE_OFFSET, bytes: attendee.toBase58() } },
  ])

export function statusOf(e: Pick<EventAccount, 'status'>): 'open' | 'finalized' | 'cancelled' {
  if ('finalized' in e.status) return 'finalized'
  if ('cancelled' in e.status) return 'cancelled'
  return 'open'
}

export function regStatusOf(r: Pick<RegistrationAccount, 'status'>): 'registered' | 'attended' {
  return 'attended' in r.status ? 'attended' : 'registered'
}
