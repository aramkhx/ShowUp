// A wallet's tickets, as on the web: open Registrations on chain (+ event + details from
// Supabase), split into upcoming and waiting to be settled, plus settled results.
import { nowSec } from '@showup/shared/format'
import { regPda } from '@showup/shared/pdas'
import { PublicKey } from '@solana/web3.js'
import { showup } from '@/constants/showup'
import {
  fetchEvent,
  fetchEvents,
  fetchRegistration,
  fetchRegistrationsForAttendee,
  statusOf,
  type EventAccount,
  type RegistrationAccount,
} from '@/features/showup/accounts'
import { getReadonlyProgram } from '@/features/showup/program'
import { DETAIL_COLS, getSupabase, type EventDetailsRow } from '@/features/showup/supabase'
import { sendIxs, type MwaSender } from '@/features/showup/tx'

export type TicketView = {
  pda: PublicKey
  reg: RegistrationAccount
  chain: EventAccount
  details: EventDetailsRow | null
}

export type ResultRow = {
  event_pda: string
  outcome: 'attended' | 'no_show' | 'refund'
  deposit: bigint
  payout: bigint
  at: number | null
  title: string
}

export type MyTickets = { upcoming: TicketView[]; waiting: TicketView[]; results: ResultRow[] }

export async function loadMyTickets(wallet: PublicKey): Promise<MyTickets> {
  const regs = await fetchRegistrationsForAttendee(wallet)
  const events = await fetchEvents(regs.map((r) => r.account.event))
  const sb = getSupabase()
  const details = new Map<string, EventDetailsRow>()
  let results: ResultRow[] = []

  if (sb) {
    const pdas = regs.map((r) => r.account.event.toBase58())
    const [d, res] = await Promise.all([
      pdas.length ? sb.from('events').select(DETAIL_COLS).in('event_pda', pdas) : Promise.resolve({ data: [] }),
      sb
        .from('results')
        .select('event_pda,outcome,deposit,payout,block_time')
        .eq('attendee', wallet.toBase58())
        .order('block_time', { ascending: false })
        .limit(30),
    ])
    for (const row of (d.data ?? []) as EventDetailsRow[]) details.set(row.event_pda, row)
    const rows = (res.data ?? []) as {
      event_pda: string
      outcome: ResultRow['outcome']
      deposit: number
      payout: number
      block_time: string | null
    }[]
    const titles = new Map<string, string>()
    const missing = rows.map((r) => r.event_pda).filter((p) => !details.has(p))
    if (missing.length) {
      const { data } = await sb.from('events').select('event_pda,title').in('event_pda', missing)
      for (const t of data ?? []) titles.set(t.event_pda as string, t.title as string)
    }
    results = rows.map((r) => ({
      event_pda: r.event_pda,
      outcome: r.outcome,
      deposit: BigInt(r.deposit),
      payout: BigInt(r.payout),
      at: r.block_time ? Math.floor(new Date(r.block_time).getTime() / 1000) : null,
      title: details.get(r.event_pda)?.title ?? titles.get(r.event_pda) ?? 'An event',
    }))
  }

  const now = nowSec()
  const upcoming: TicketView[] = []
  const waiting: TicketView[] = []
  regs.forEach((r, i) => {
    const chain = events[i]
    if (!chain) return
    const t = { pda: r.account.event, reg: r.account, chain, details: details.get(r.account.event.toBase58()) ?? null }
    const live = statusOf(chain) === 'open' && now <= chain.checkinCloseTs.toNumber()
    ;(live ? upcoming : waiting).push(t)
  })
  upcoming.sort((a, b) => a.chain.startTs.toNumber() - b.chain.startTs.toNumber())
  waiting.sort((a, b) => b.chain.startTs.toNumber() - a.chain.startTs.toNumber())
  return { upcoming, waiting, results }
}

/** One ticket: the event, this wallet's Registration (null if none) and the details. */
export async function loadTicket(
  event: PublicKey,
  wallet: PublicKey,
): Promise<{ chain: EventAccount; reg: RegistrationAccount | null; details: EventDetailsRow | null } | null> {
  const [chain, reg] = await Promise.all([fetchEvent(event), fetchRegistration(event, wallet).catch(() => null)])
  if (!chain) return null
  const sb = getSupabase()
  const details = sb
    ? (((await sb.from('events').select(DETAIL_COLS).eq('event_pda', event.toBase58()).maybeSingle())
        .data as EventDetailsRow | null) ?? null)
    : null
  return { chain, reg, details }
}

/** A different ticket key on chain (update_ticket_key), when this wallet's signature gives another one. */
export async function rebindTicketKey(wallet: MwaSender, event: PublicKey, newPubkey: Uint8Array): Promise<string> {
  const ix = await getReadonlyProgram()
    .methods.updateTicketKey(new PublicKey(newPubkey))
    .accountsPartial({
      attendee: wallet.publicKey,
      event,
      registration: regPda(event, wallet.publicKey, showup.programId),
    })
    .instruction()
  return sendIxs(wallet, [ix])
}

const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
const ATA_PROGRAM = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
const ata = (owner: PublicKey, mint: PublicKey) =>
  PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN_PROGRAM.toBuffer(), mint.toBuffer()], ATA_PROGRAM)[0]

/** Cancel the RSVP before the free-cancellation deadline: the full deposit comes back. */
export async function cancelRsvp(wallet: MwaSender, event: PublicKey): Promise<string> {
  const ix = await getReadonlyProgram()
    .methods.cancelRegistration()
    .accountsPartial({
      attendee: wallet.publicKey,
      event,
      mint: showup.usdcMint,
      attendeeToken: ata(wallet.publicKey, showup.usdcMint),
      registration: regPda(event, wallet.publicKey, showup.programId),
    })
    .instruction()
  return sendIxs(wallet, [ix])
}

/** "you came", "you didn't come", "refunded" for a result row. */
export function resultLine(r: ResultRow): { text: string; delta: bigint } {
  if (r.outcome === 'attended')
    return { text: r.payout === r.deposit ? 'everyone came' : 'you came', delta: r.payout - r.deposit }
  if (r.outcome === 'no_show') return { text: "you didn't come", delta: -r.deposit }
  return { text: 'refunded', delta: 0n }
}
