// The door phone, as on the web: its own scanner key per event (kept in the Android Keystore
// via SecureStore), set_scanner_key + a 0.01 SOL top-up in one host approval, check_in
// signed by the scanner key with no wallet pop-ups, and the guest list with names and bands.
import { nowSec } from '@showup/shared/format'
import { tierFor, type Tier } from '@showup/shared/money'
import { profilePda, regPda, REGISTRATION_EVENT_OFFSET } from '@showup/shared/pdas'
import { explainError } from '@showup/shared/errors'
import { Keypair, PublicKey, SystemProgram, Transaction, type TransactionInstruction } from '@solana/web3.js'
import bs58 from 'bs58'
import * as SecureStore from 'expo-secure-store'
import { showup } from '@/constants/showup'
import { regStatusOf, statusOf, type EventAccount } from '@/features/showup/accounts'
import { getConnection, getReadonlyProgram } from '@/features/showup/program'
import { DETAIL_COLS, getSupabase, type EventDetailsRow } from '@/features/showup/supabase'
import { sendIxs, TxError, type MwaSender } from '@/features/showup/tx'

/** 0.01 SOL: about 2,000 check-in fees. */
export const SCANNER_TOP_UP_LAMPORTS = 10_000_000
/** Below this the setup tops the key up again. */
export const SCANNER_MIN_LAMPORTS = 1_000_000
/** Check-in opens 2 hours before the start (the program's rule). */
export const CHECK_IN_OPENS_BEFORE = 7200

const scannerStoreKey = (event: string) => `scanner.${event}`

export async function loadScannerKey(event: string): Promise<Keypair | null> {
  try {
    const secret = await SecureStore.getItemAsync(scannerStoreKey(event))
    return secret ? Keypair.fromSecretKey(bs58.decode(secret)) : null
  } catch {
    return null
  }
}

export async function getOrCreateScannerKey(event: string): Promise<Keypair> {
  const existing = await loadScannerKey(event)
  if (existing) return existing
  const kp = Keypair.generate()
  await SecureStore.setItemAsync(scannerStoreKey(event), bs58.encode(kp.secretKey))
  return kp
}

/** One host approval: point the event at this phone's key and give it fee money. */
export async function setUpScanner(
  host: MwaSender,
  event: PublicKey,
  scanner: PublicKey,
  opts: { setKey: boolean; topUp: boolean },
): Promise<string> {
  const ixs: TransactionInstruction[] = []
  if (opts.setKey) {
    ixs.push(
      await getReadonlyProgram().methods.setScannerKey(scanner).accountsPartial({ host: host.publicKey, event }).instruction(),
    )
  }
  if (opts.topUp) {
    ixs.push(SystemProgram.transfer({ fromPubkey: host.publicKey, toPubkey: scanner, lamports: SCANNER_TOP_UP_LAMPORTS }))
  }
  return sendIxs(host, ixs)
}

/** check_in signed (and paid for) by the scanner key. Preflight simulates first. */
export async function checkInWithScanner(scanner: Keypair, event: PublicKey, attendee: PublicKey): Promise<string> {
  const connection = getConnection()
  const ix = await getReadonlyProgram()
    .methods.checkIn()
    .accountsPartial({ checker: scanner.publicKey, event, registration: regPda(event, attendee, showup.programId) })
    .instruction()
  const latest = await connection.getLatestBlockhash('confirmed')
  const tx = new Transaction({ feePayer: scanner.publicKey, ...latest }).add(ix)
  tx.sign(scanner)
  try {
    const sig = await connection.sendRawTransaction(tx.serialize(), { preflightCommitment: 'confirmed' })
    const res = await connection.confirmTransaction({ signature: sig, ...latest }, 'confirmed')
    if (res.value.err) throw new Error(JSON.stringify(res.value.err))
    return sig
  } catch (e) {
    const logs = (e as { logs?: string[] }).logs ?? []
    throw new TxError(explainError({ message: String((e as Error)?.message ?? e) + '\n' + logs.join('\n') }), logs)
  }
}

export type Person = {
  attendee: string
  status: 'registered' | 'attended'
  checkedInAt: number
  deposit: bigint
  name: string | null
  tier: Tier
}
export const shortWallet = (w: string) => `${w.slice(0, 4)}…${w.slice(-4)}`
export const nameOf = (p: Pick<Person, 'name' | 'attendee'>) => p.name ?? shortWallet(p.attendee)

/** Every open RSVP for the event, with display names (Supabase) and bands (UserProfile). */
export async function loadPeople(event: PublicKey): Promise<Person[]> {
  const program = getReadonlyProgram()
  const regs = await program.account.registration.all([
    { memcmp: { offset: REGISTRATION_EVENT_OFFSET, bytes: event.toBase58() } },
  ])
  const wallets = regs.map((r) => r.account.attendee)
  const sb = getSupabase()
  const [profiles, names] = await Promise.all([
    wallets.length
      ? program.account.userProfile.fetchMultiple(wallets.map((w) => profilePda(w, showup.programId)))
      : Promise.resolve([]),
    (async () => {
      const map = new Map<string, string>()
      if (!sb || !wallets.length) return map
      const { data } = await sb
        .from('profiles')
        .select('wallet,display_name')
        .in(
          'wallet',
          wallets.map((w) => w.toBase58()),
        )
      for (const r of data ?? []) map.set(r.wallet as string, r.display_name as string)
      return map
    })(),
  ])
  return regs
    .map((r, i) => {
      const w = r.account.attendee.toBase58()
      const p = profiles[i]
      return {
        attendee: w,
        status: regStatusOf(r.account),
        checkedInAt: r.account.checkedInAt.toNumber(),
        deposit: BigInt(r.account.deposit.toString()),
        name: names.get(w) ?? null,
        tier: tierFor(p ? { attended: p.attended, noShows: p.noShows } : null),
      }
    })
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
}

export type HostedEvent = { pda: PublicKey; chain: EventAccount; details: EventDetailsRow | null }

/** Events this wallet hosts whose check-in hasn't closed, soonest first. */
export async function loadHostedEvents(host: PublicKey): Promise<HostedEvent[]> {
  const all = await getReadonlyProgram().account.event.all([{ memcmp: { offset: 8, bytes: host.toBase58() } }])
  const now = nowSec()
  const live = all.filter((e) => statusOf(e.account) === 'open' && e.account.checkinCloseTs.toNumber() >= now)
  const sb = getSupabase()
  const details = new Map<string, EventDetailsRow>()
  if (sb && live.length) {
    const { data } = await sb
      .from('events')
      .select(DETAIL_COLS)
      .in(
        'event_pda',
        live.map((e) => e.publicKey.toBase58()),
      )
    for (const d of (data ?? []) as EventDetailsRow[]) details.set(d.event_pda, d)
  }
  return live
    .map((e) => ({ pda: e.publicKey, chain: e.account, details: details.get(e.publicKey.toBase58()) ?? null }))
    .sort((a, b) => a.chain.startTs.toNumber() - b.chain.startTs.toNumber())
}

export const eventTitle = (d: EventDetailsRow | null) => d?.title ?? 'Untitled event'
export { PublicKey }
