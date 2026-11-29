// door-scanner.png, failed-scan.png, check-in-by-name.png, native. The camera reads a ticket
// code; it's judged on this phone against the attendee's on-chain ticket key (the same
// @showup/shared code the web scanner runs), then check_in is signed by this phone's scanner
// key with no wallet pop-ups. "Find by name" is the fallback for dead phones.
import { fmtTime, nowSec } from '@showup/shared/format'
import { formatUsdc } from '@showup/shared/money'
import { failCopy, judge, precheck, type FailReason } from '@showup/shared/scan'
import type { Explained } from '@showup/shared/errors'
import { PublicKey, type Keypair, type Transaction } from '@solana/web3.js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useCallback, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { fetchEvent, fetchRegistration, regStatusOf, statusOf } from '@/features/showup/accounts'
import { getConnection } from '@/features/showup/program'
import { explain, type MwaSender } from '@/features/showup/tx'
import { Bars } from '@/ui/Bars'
import { Button, ErrorNote } from '@/ui/Bits'
import { Icon } from '@/ui/Icon'
import { Avatar, BandChip } from '@/ui/People'
import { Stamp } from '@/ui/Stamp'
import { color, font } from '@/ui/theme'
import { DoorCamera } from './door-camera'
import {
  CHECK_IN_OPENS_BEFORE,
  checkInWithScanner,
  getOrCreateScannerKey,
  loadPeople,
  loadScannerKey,
  nameOf,
  SCANNER_MIN_LAMPORTS,
  setUpScanner,
  type Person,
} from './door-data'

type Result =
  | { kind: 'in'; person: Person; at: number }
  | { kind: 'fail'; reason: FailReason; at: number; when?: number }
  | { kind: 'error'; error: Explained; at: number }

export function DoorScreen({ event: eventText }: { event: string }) {
  const { account, signAndSendTransaction } = useMobileWallet()
  const queryClient = useQueryClient()
  const event = useMemo(() => {
    try {
      return new PublicKey(eventText)
    } catch {
      return null
    }
  }, [eventText])

  // The Event account drives the "<a> of <r> in" pill: re-read every 5 s while the door is open.
  const chainQ = useQuery({
    queryKey: ['door-event', eventText],
    queryFn: () => fetchEvent(event!),
    enabled: !!event,
    refetchInterval: 5000,
  })
  const peopleQ = useQuery({ queryKey: ['door-people', eventText], queryFn: () => loadPeople(event!), enabled: !!event })
  const scannerQ = useQuery({
    queryKey: ['door-scanner', eventText],
    queryFn: async () => {
      const scanner = await loadScannerKey(eventText)
      const lamports = scanner ? await getConnection().getBalance(scanner.publicKey) : 0
      return { scanner, lamports }
    },
    enabled: !!event,
  })

  const [view, setView] = useState<'scan' | 'names'>('scan')
  const [result, setResult] = useState<Result | null>(null)
  const [setupPending, setSetupPending] = useState(false)
  const [setupError, setSetupError] = useState<Explained | null>(null)
  const busy = useRef(false)

  const chain = chainQ.data
  const people = peopleQ.data ?? null
  const scanner: Keypair | null = scannerQ.data?.scanner ?? null
  const ready = Boolean(
    chain && scanner && chain.scannerKey.equals(scanner.publicKey) && (scannerQ.data?.lamports ?? 0) >= SCANNER_MIN_LAMPORTS,
  )

  const refreshPeople = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['door-people', eventText] }),
      queryClient.invalidateQueries({ queryKey: ['door-event', eventText] }),
    ])
    return queryClient.getQueryData<Person[]>(['door-people', eventText]) ?? null
  }, [queryClient, eventText])

  const checkIn = useCallback(
    async (attendee: string): Promise<Result> => {
      const at = nowSec()
      if (!event || !scanner)
        return { kind: 'error', error: { title: "This phone isn't set up.", action: 'Set up the door scanner first.' }, at }
      try {
        await checkInWithScanner(scanner, event, new PublicKey(attendee))
        const fresh = await refreshPeople().catch(() => null)
        const person = fresh?.find((p) => p.attendee === attendee) ??
          people?.find((p) => p.attendee === attendee) ?? {
            attendee,
            status: 'attended' as const,
            checkedInAt: at,
            deposit: 0n,
            name: null,
            tier: 'new' as const,
          }
        return { kind: 'in', person, at }
      } catch (e) {
        const explained = explain(e)
        if (explained.code === 'AlreadyAttended') return { kind: 'fail', reason: 'already_in', at }
        return { kind: 'error', error: explained, at }
      }
    },
    [event, scanner, refreshPeople, people],
  )

  const show = useCallback((r: Result) => {
    setResult(r)
    void Haptics.notificationAsync(
      r.kind === 'in' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
    ).catch(() => undefined)
  }, [])

  const onCode = useCallback(
    async (code: string) => {
      if (busy.current || result || !event) return
      busy.current = true
      try {
        const at = nowSec()
        const pre = precheck(code, eventText)
        if (!pre.ok) return show({ kind: 'fail', reason: pre.reason, at })
        const reg = await fetchRegistration(event, new PublicKey(pre.attendee))
        const j = judge(
          code,
          eventText,
          reg
            ? {
                ticketPubkey: reg.ticketPubkey.toBase58(),
                status: regStatusOf(reg),
                checkedInAt: reg.checkedInAt.toNumber(),
              }
            : null,
          nowSec(),
        )
        if (!j.ok) return show({ kind: 'fail', reason: j.reason, at, when: j.at })
        show(await checkIn(j.attendee))
      } catch (e) {
        show({ kind: 'error', error: explain(e), at: nowSec() })
      } finally {
        busy.current = false
      }
    },
    [event, eventText, result, checkIn, show],
  )

  async function runSetup() {
    if (!event || !chain || !account) return
    setSetupPending(true)
    setSetupError(null)
    try {
      const key = await getOrCreateScannerKey(eventText)
      const lamports = await getConnection().getBalance(key.publicKey)
      const host: MwaSender = {
        publicKey: account.publicKey,
        signAndSendTransaction: (tx: Transaction, slot: number) => signAndSendTransaction(tx, slot),
      }
      await setUpScanner(host, event, key.publicKey, {
        setKey: !chain.scannerKey.equals(key.publicKey),
        topUp: lamports < SCANNER_MIN_LAMPORTS,
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['door-event', eventText] }),
        queryClient.invalidateQueries({ queryKey: ['door-scanner', eventText] }),
      ])
    } catch (e) {
      setSetupError(explain(e))
    } finally {
      setSetupPending(false)
    }
  }

  const count = chain ? `${chain.attendedCount} of ${chain.registeredCount} in` : ''
  const loadError = chainQ.error ?? peopleQ.error ?? scannerQ.error

  if (!event || chain === null) {
    return (
      <Dark count="">
        <Centered title="This event isn't on chain." line="It may have been settled and closed." />
      </Dark>
    )
  }
  if (loadError && !chain) {
    return (
      <Dark count="">
        <View style={{ padding: 16 }}>
          <ErrorNote
            dark
            {...explain(loadError)}
            onRetry={() => {
              void chainQ.refetch()
              void peopleQ.refetch()
              void scannerQ.refetch()
            }}
          />
        </View>
      </Dark>
    )
  }
  if (!chain || !scannerQ.data) {
    return (
      <Dark count="">
        <Text style={styles.loading}>Getting the door ready…</Text>
      </Dark>
    )
  }

  const status = statusOf(chain)
  const close = chain.checkinCloseTs.toNumber()
  const opens = chain.startTs.toNumber() - CHECK_IN_OPENS_BEFORE
  if (status !== 'open' || nowSec() > close) {
    return (
      <Dark count={count}>
        <Centered
          title={status === 'cancelled' ? 'This event was cancelled.' : 'Check-in has closed.'}
          line={
            status === 'cancelled'
              ? 'Everyone gets their deposit back.'
              : 'Settle the event on the ShowUp website to pay everyone.'
          }
        />
      </Dark>
    )
  }

  if (!ready) {
    const isHost = account?.publicKey.equals(chain.host) ?? false
    return (
      <Dark count={count}>
        <View style={styles.setup}>
          <Icon name="scan" size={32} tint={color.signal} />
          <Text accessibilityRole="header" style={styles.setupTitle}>
            Set up this phone for the door
          </Text>
          <Text style={styles.setupText}>
            One approval from the host wallet lets this phone check people in on its own, with no pop-ups at the door. It
            also moves 0.01 SOL to the phone for check-in fees. Setting up a new phone stops the old one.
          </Text>
          {setupError ? (
            <Text accessibilityRole="alert" style={styles.setupError}>
              {setupError.title} {setupError.action}
            </Text>
          ) : null}
          <View style={{ marginTop: 20 }}>
            {isHost ? (
              <Button block testID="set-up-door" pending={setupPending} pendingLabel="Waiting for your wallet…" onPress={() => void runSetup()}>
                Set up door scanner
              </Button>
            ) : (
              <Text style={styles.setupText}>Connect the wallet that hosts this event to set it up.</Text>
            )}
          </View>
        </View>
      </Dark>
    )
  }

  if (view === 'names') {
    return (
      <ByName
        people={people ?? []}
        count={count}
        onBack={() => setView('scan')}
        checkIn={checkIn}
        onFailed={(r) => {
          show(r)
          setView('scan')
        }}
      />
    )
  }

  return (
    <Dark count={count} fill>
      <DoorCamera paused={Boolean(result)} onCode={(c) => void onCode(c)} />
      <Text style={[styles.hint, nowSec() < opens && { color: color.money }]}>
        {nowSec() < opens ? `Check-in opens at ${fmtTime(opens)}.` : 'Point the camera at a ticket code'}
      </Text>
      <ResultPanel result={result} onFindByName={() => setView('names')} onNext={() => setResult(null)} />
    </Dark>
  )
}

function Dark({ count, children, fill }: { count: string; children: React.ReactNode; fill?: boolean }) {
  return (
    <SafeAreaView edges={['top']} style={styles.dark}>
      <Bars dark />
      <View style={styles.top}>
        <View style={styles.topLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to your events"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/hosting'))}
            style={styles.back}
          >
            <Icon name="back" tint={color.paper} />
          </Pressable>
          <Text style={styles.topTitle}>Door scanner</Text>
        </View>
        {count ? (
          <View style={styles.pill} accessibilityLiveRegion="polite">
            <Text style={styles.pillText}>{count}</Text>
          </View>
        ) : null}
      </View>
      {fill ? <View style={{ flex: 1 }}>{children}</View> : <ScrollView>{children}</ScrollView>}
    </SafeAreaView>
  )
}

function Centered({ title, line }: { title: string; line: string }) {
  return (
    <View style={{ marginHorizontal: 24, marginTop: 120, alignItems: 'center' }}>
      <Text style={styles.centerTitle}>{title}</Text>
      <Text style={styles.centerLine}>{line}</Text>
    </View>
  )
}

function ResultPanel({
  result,
  onFindByName,
  onNext,
}: {
  result: Result | null
  onFindByName: () => void
  onNext: () => void
}) {
  const insets = useSafeAreaInsets()
  return (
    <View
      accessibilityLiveRegion="assertive"
      style={[styles.panel, { minHeight: (result ? 368 : 140) + insets.bottom, paddingBottom: 24 + insets.bottom }]}
    >
      {result?.kind === 'in' ? (
        <View style={{ paddingRight: 120 }}>
          <View style={styles.stampSpot}>
            <Stamp kind="in" sub={fmtTime(result.at)} />
          </View>
          <Text style={styles.kicker}>Checked in</Text>
          <Text style={styles.big}>{nameOf(result.person)}</Text>
          <View style={styles.chipRow}>
            <BandChip tier={result.person.tier} />
            {result.person.deposit > 0n ? (
              <Text style={styles.quiet}>locked {formatUsdc(result.person.deposit)} USDC</Text>
            ) : null}
          </View>
        </View>
      ) : result?.kind === 'fail' ? (
        <FailBody reason={result.reason} at={result.at} when={result.when} />
      ) : result?.kind === 'error' ? (
        <View>
          <Text style={[styles.kicker, { color: color.danger, fontFamily: font.semibold }]}>Not checked in</Text>
          <Text style={[styles.big, { fontSize: 26, lineHeight: 29 }]}>{result.error.title}</Text>
          <Text style={styles.body}>{result.error.action}</Text>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button variant="light" size="md" onPress={onFindByName} style={styles.soft}>
          Find by name
        </Button>
        {result ? (
          <Button size="md" onPress={onNext} style={{ flex: 1, minHeight: 54 }}>
            {result.kind === 'in' ? 'Scan next' : 'Scan again'}
          </Button>
        ) : (
          <Text style={styles.local}>Codes are checked on this phone</Text>
        )}
      </View>
    </View>
  )
}

function FailBody({ reason, at, when }: { reason: FailReason; at: number; when?: number }) {
  const copy = failCopy(reason, when ? fmtTime(when) : undefined)
  return (
    <View>
      <View style={styles.stampSpot}>
        <Stamp kind="notIn" sub={fmtTime(at)} />
      </View>
      <Text style={[styles.kicker, { color: color.danger, fontFamily: font.semibold }]}>Not checked in</Text>
      <Text style={[styles.big, { maxWidth: 210 }]}>{copy.title}</Text>
      <Text style={[styles.body, { maxWidth: 220 }]}>{copy.why}</Text>
      <View style={styles.next}>
        <Icon name="refresh" size={20} tint={color.signal} />
        <Text style={[styles.body, { marginTop: 0, flex: 1, fontSize: 14 }]}>{copy.next}</Text>
      </View>
    </View>
  )
}

function ByName({
  people,
  count,
  onBack,
  checkIn,
  onFailed,
}: {
  people: Person[]
  count: string
  onBack: () => void
  checkIn: (attendee: string) => Promise<Result>
  onFailed: (r: Result) => void
}) {
  const [q, setQ] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<{ attendee: string; text: string } | null>(null)
  const query = q.trim().toLowerCase()
  const matches = query
    ? people.filter((p) => (p.name ?? '').toLowerCase().includes(query) || p.attendee.toLowerCase().startsWith(query))
    : people

  async function go(attendee: string) {
    setPending(attendee)
    setError(null)
    const r = await checkIn(attendee)
    setPending(null)
    if (r.kind === 'error') setError({ attendee, text: `${r.error.title} ${r.error.action}` })
    else if (r.kind === 'fail') onFailed(r)
    else void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: color.ground }}>
      <Bars dark={false} />
      <View style={styles.top}>
        <View style={styles.topLeft}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to scanner" onPress={onBack} style={styles.back}>
            <Icon name="back" />
          </Pressable>
          <Text accessibilityRole="header" style={styles.namesTitle}>
            Check in by name
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: color.paper }]}>
          <Text style={[styles.pillText, { color: color.ink }]}>{count}</Text>
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}>
        <View style={styles.search}>
          <Icon name="search" size={22} tint={color.quiet} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Name or wallet"
            placeholderTextColor={color.quiet}
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Search by name or wallet"
            style={styles.searchInput}
          />
        </View>
        <Text style={styles.matchCount}>
          {query
            ? `${matches.length} ${matches.length === 1 ? 'person matches' : 'people match'}`
            : `${people.length} on the list`}
        </Text>
        {people.length === 0 ? (
          <Text style={styles.emptyLine}>Nobody has RSVP&apos;d to this event yet.</Text>
        ) : query && matches.length === 0 ? (
          <Text style={styles.emptyLine}>
            No one matches “{q.trim()}”. Try part of their name or the start of their wallet.
          </Text>
        ) : null}
        <View style={{ paddingHorizontal: 20 }}>
          {matches.map((p) => (
            <View key={p.attendee} style={styles.personRow}>
              <View style={styles.personLine}>
                <Avatar name={p.name ?? p.attendee.slice(0, 2)} seed={p.attendee} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text numberOfLines={1} style={styles.personName}>
                    {nameOf(p)}
                  </Text>
                  <BandChip tier={p.tier} dot={false} />
                </View>
                {p.status === 'attended' ? (
                  <View style={styles.inAt}>
                    <Icon name="check" size={16} tint={color.signal} />
                    <Text style={styles.inAtText}>In at {fmtTime(p.checkedInAt)}</Text>
                  </View>
                ) : (
                  <Button
                    size="sm"
                    pending={pending === p.attendee}
                    pendingLabel="Checking in…"
                    disabled={pending !== null}
                    onPress={() => void go(p.attendee)}
                  >
                    Check in
                  </Button>
                )}
              </View>
              {error?.attendee === p.attendee ? (
                <Text accessibilityRole="alert" style={styles.rowError}>
                  {error.text}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
        <View style={styles.idNote}>
          <Icon name="alert" size={22} tint={color.danger} />
          <Text style={[styles.body, { marginTop: 0, flex: 1 }]}>
            For people whose phone died. Check their ID first: everyone you check in gets paid.
          </Text>
        </View>
        <View style={{ marginTop: 'auto', paddingHorizontal: 16, paddingTop: 24 }}>
          <Button block onPress={onBack}>
            Back to scanner
          </Button>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: color.night },
  top: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 8, paddingRight: 12 },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontFamily: font.semibold, fontSize: 16, color: color.paper },
  pill: { height: 32, borderRadius: 16, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  pillText: { fontFamily: font.bold, fontSize: 14, color: color.paper },
  loading: { fontFamily: font.regular, fontSize: 14, color: color.lilac, textAlign: 'center', marginTop: 160 },
  centerTitle: { fontFamily: font.display, fontSize: 22, color: color.paper, textAlign: 'center' },
  centerLine: { fontFamily: font.regular, fontSize: 15, color: color.lilac, textAlign: 'center', marginTop: 8 },
  setup: { marginHorizontal: 16, marginTop: 56, backgroundColor: color.paper, borderRadius: 28, padding: 24 },
  setupTitle: { fontFamily: font.display, fontSize: 22, lineHeight: 26, color: color.ink, marginTop: 12 },
  setupText: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: color.quiet, marginTop: 8 },
  setupError: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: color.danger, marginTop: 12 },
  hint: { fontFamily: font.regular, fontSize: 14, color: color.lilac, textAlign: 'center', marginTop: 12 },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.paper,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 24,
    paddingTop: 26,
  },
  stampSpot: { position: 'absolute', right: -6, top: -8 },
  kicker: { fontFamily: font.regular, fontSize: 14, color: color.quiet },
  big: { fontFamily: font.display, fontSize: 30, lineHeight: 32, color: color.ink, marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 12 },
  quiet: { fontFamily: font.regular, fontSize: 14, color: color.quiet },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: color.ink, marginTop: 8 },
  next: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    backgroundColor: color.ground,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 16,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 'auto', paddingTop: 20, alignItems: 'center' },
  soft: { flex: 1, minHeight: 54, backgroundColor: color.ground },
  local: { flex: 1, fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: color.quiet, textAlign: 'center' },
  namesTitle: { fontFamily: font.display, fontSize: 18, color: color.ink },
  search: {
    marginHorizontal: 16,
    marginTop: 8,
    height: 56,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: color.ink,
    backgroundColor: color.paper,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, fontFamily: font.regular, fontSize: 17, color: color.ink, paddingVertical: 0 },
  matchCount: { fontFamily: font.regular, fontSize: 14, color: color.quiet, marginHorizontal: 20, marginTop: 14 },
  emptyLine: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: color.quiet, marginHorizontal: 20, marginTop: 12 },
  personRow: { borderBottomWidth: 1, borderBottomColor: color.line, paddingVertical: 10 },
  personLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  personName: { fontFamily: font.semibold, fontSize: 16, color: color.ink },
  inAt: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  inAtText: { fontFamily: font.semibold, fontSize: 14, color: color.signal },
  rowError: { fontFamily: font.regular, fontSize: 13.5, lineHeight: 19, color: color.danger, marginTop: 8 },
  idNote: {
    marginHorizontal: 16,
    marginTop: 20,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    backgroundColor: color.paper,
    borderRadius: 24,
    padding: 16,
  },
})
