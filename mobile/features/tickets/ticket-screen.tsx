// ticket.png, native: the rotating QR on a tag over an orange band, Directions, Add to
// calendar, Cancel RSVP. The code is signed with the ticket key, derived exactly as on the
// web (same message, same app domain), cached in SecureStore, and rebound on chain with
// update_ticket_key only if this wallet's signature gives a different key.
import { fmtDayTime, fmtTime, nowSec } from '@showup/shared/format'
import { formatUsdc } from '@showup/shared/money'
import { encodeTicketCode, secondsUntilNextWindow, WINDOW_SECONDS, windowAt } from '@showup/shared/ticket/code'
import { deriveTicketKey, ensureTicketKey } from '@showup/shared/ticket/key'
import type { Explained } from '@showup/shared/errors'
import { PublicKey, type Transaction } from '@solana/web3.js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { router } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type nacl from 'tweetnacl'
import { showup } from '@/constants/showup'
import { regStatusOf, statusOf } from '@/features/showup/accounts'
import { displayName } from '@/features/showup/supabase'
import { explain, type MwaSender } from '@/features/showup/tx'
import { Bars } from '@/ui/Bars'
import { Button, EmptyState, ErrorNote, Skeleton } from '@/ui/Bits'
import { Icon } from '@/ui/Icon'
import { QrCode } from '@/ui/QrCode'
import { color, font } from '@/ui/theme'
import { cancelRsvp, loadTicket, rebindTicketKey } from './data'
import { loadTicketKey, saveTicketKey } from './key-store'

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

export function TicketScreen({ event: eventText }: { event: string }) {
  const { account, signMessage, signAndSendTransaction } = useMobileWallet()
  const wallet = account!.publicKey
  const walletText = wallet.toBase58()
  const queryClient = useQueryClient()
  const event = useMemo(() => {
    try {
      return new PublicKey(eventText)
    } catch {
      return null
    }
  }, [eventText])

  const q = useQuery({
    queryKey: ['ticket', eventText, walletText],
    queryFn: () => loadTicket(event!, wallet),
    enabled: !!event,
  })
  const name = useQuery({ queryKey: ['name', walletText], queryFn: () => displayName(walletText) })

  const [key, setKey] = useState<nacl.SignKeyPair | null>(null)
  const [unlocking, setUnlocking] = useState(false)
  const [keyError, setKeyError] = useState<Explained | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<Explained | null>(null)
  const [now, setNow] = useState(() => nowSec())
  const reg = q.data?.reg ?? null

  const sender: MwaSender = useMemo(
    () => ({
      publicKey: wallet,
      signAndSendTransaction: (tx: Transaction, slot: number) => signAndSendTransaction(tx, slot),
    }),
    [wallet, signAndSendTransaction],
  )

  // A cached key that matches the chain shows the code with no wallet prompt.
  useEffect(() => {
    let cancelled = false
    if (!reg) return
    loadTicketKey(eventText, walletText).then((cached) => {
      if (!cancelled && cached && new PublicKey(cached.publicKey).equals(reg.ticketPubkey)) setKey(cached)
    })
    return () => {
      cancelled = true
    }
  }, [reg, eventText, walletText])

  // Tick every second for the countdown; the code itself changes every 15 s.
  useEffect(() => {
    const t = setInterval(() => setNow(nowSec()), 1000)
    return () => clearInterval(t)
  }, [])

  const unlock = useCallback(async () => {
    if (!event || !reg) return
    setUnlocking(true)
    setKeyError(null)
    try {
      const result = await ensureTicketKey({
        onChainPubkey: reg.ticketPubkey.toBytes(),
        loadCached: () => loadTicketKey(eventText, walletText),
        derive: () => deriveTicketKey((m) => signMessage(m), showup.appDomain, eventText),
        rebind: async (pub) => {
          await rebindTicketKey(sender, event, pub)
        },
        save: (k) => saveTicketKey(eventText, walletText, k),
      })
      setKey(result.key)
    } catch (e) {
      setKeyError(explain(e))
    } finally {
      setUnlocking(false)
    }
  }, [event, reg, eventText, walletText, signMessage, sender])

  function confirmCancel(deposit: bigint) {
    Alert.alert(
      'Cancel your RSVP?',
      `You get your ${formatUsdc(deposit)} USDC deposit back, and your spot goes to someone else.`,
      [
        { text: 'Keep my spot', style: 'cancel' },
        { text: 'Cancel RSVP', style: 'destructive', onPress: () => void cancel() },
      ],
    )
  }

  async function cancel() {
    if (!event) return
    setCancelling(true)
    setCancelError(null)
    try {
      await cancelRsvp(sender, event)
      await queryClient.invalidateQueries({ queryKey: ['tickets'] })
      router.back()
    } catch (e) {
      setCancelError(explain(e))
      setCancelling(false)
    }
  }

  if (!event) return <Shell notice="That isn't a ticket link." />
  if (q.error)
    return (
      <Shell>
        <View style={{ padding: 20 }}>
          <ErrorNote dark {...explain(q.error)} onRetry={() => void q.refetch()} />
        </View>
      </Shell>
    )
  if (!q.data)
    return (
      <Shell>
        <View style={{ paddingHorizontal: 45, paddingTop: 16 }} accessibilityLabel="Loading ticket">
          <Skeleton dark style={{ height: 460, borderRadius: 28 }} />
        </View>
      </Shell>
    )
  if (!reg) return <Shell notice="You don't have a ticket for this event on this wallet." />

  const { chain, details } = q.data
  const title = details?.title ?? 'Untitled event'
  const start = chain.startTs.toNumber()
  const end = chain.checkinCloseTs.toNumber()
  const deadline = chain.cancelDeadline.toNumber()
  const deposit = BigInt(reg.deposit.toString())
  const attended = regStatusOf(reg) === 'attended'
  const status = statusOf(chain)
  const place = details?.place || 'Place to be announced'
  const placeLine = [details?.place, details?.place_detail].filter(Boolean).join(', ')
  const canCancel = status === 'open' && !attended && now < deadline
  const live = !attended && status === 'open'
  const remaining = secondsUntilNextWindow(now)
  const code = key ? encodeTicketCode(eventText, walletText, windowAt(now), key.secretKey) : null
  const who = name.data ?? short(walletText)

  return (
    <Shell>
      <View style={styles.band} />
      <View style={styles.tag}>
        <View style={styles.slot} />
        {attended ? (
          <View style={styles.qrBox}>
            <View style={styles.stamp}>
              <Icon name="check" size={44} tint={color.paper} stroke={3} />
            </View>
            <Text style={styles.qrNote}>You&apos;re checked in at {fmtTime(reg.checkedInAt.toNumber())}</Text>
          </View>
        ) : status !== 'open' ? (
          <View style={styles.qrBox}>
            <Text style={styles.qrNote}>
              {status === 'cancelled'
                ? 'The host cancelled this event. You get a full refund.'
                : 'This event has ended. See what happens next on the ShowUp website.'}
            </Text>
          </View>
        ) : code ? (
          <QrCode value={code} label={`Rotating check-in code for ${who}`} />
        ) : (
          <View style={styles.qrBox}>
            <Icon name="lock" size={32} />
            <Text style={styles.qrHint}>Your wallet signs once to show your code on this phone. It&apos;s free.</Text>
            <Button
              size="sm"
              testID="show-my-code"
              pending={unlocking}
              pendingLabel="Waiting for your wallet…"
              onPress={() => void unlock()}
            >
              Show my code
            </Button>
          </View>
        )}
        <View style={styles.nameRow}>
          <Text numberOfLines={1} style={styles.name}>
            {who}
          </Text>
          {code && live ? <Text style={styles.countdown}>New code in {remaining} s</Text> : null}
        </View>
        {code && live ? (
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(remaining / WINDOW_SECONDS) * 100}%` }]} />
          </View>
        ) : null}
        <View style={styles.perf}>
          <View style={[styles.notch, { left: -11 }]} />
          <View style={styles.dashes}>
            {Array.from({ length: 22 }, (_, i) => (
              <View key={i} style={styles.dash} />
            ))}
          </View>
          <View style={[styles.notch, { right: -11 }]} />
        </View>
        <View style={styles.foot}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={styles.footStrong}>
              {title}
            </Text>
            <Text style={styles.footQuiet}>{fmtDayTime(start)}</Text>
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text numberOfLines={1} style={styles.footStrong}>
              {place}
            </Text>
            <Text style={styles.footQuiet}>{formatUsdc(deposit)} USDC locked</Text>
          </View>
        </View>
      </View>

      {keyError ? (
        <View style={{ marginHorizontal: 24, marginTop: 16 }}>
          <ErrorNote dark title={keyError.title} action={keyError.action} onRetry={() => void unlock()} />
        </View>
      ) : null}

      <View style={{ paddingHorizontal: 24, paddingTop: 36 }}>
        <Text accessibilityRole="header" style={styles.h1}>
          {attended ? 'Enjoy the event' : 'Show this at the door'}
        </Text>
        <Text style={styles.lead}>
          {attended
            ? 'Your deposit comes back with a bonus after the host settles the event.'
            : "The code changes every 15 seconds, so a screenshot won't get anyone in."}
        </Text>
        <View style={styles.chips}>
          <Chip
            icon="pin"
            label="Directions"
            onPress={() =>
              Linking.openURL(
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(placeLine || place)}`,
              )
            }
          />
          <Chip
            icon="calendar"
            label="Add to calendar"
            onPress={() => Linking.openURL(calendarUrl({ title, start, end, place: placeLine || place, event: eventText }))}
          />
        </View>
      </View>

      {live ? (
        <View style={{ paddingHorizontal: 20, paddingTop: 40 }}>
          {canCancel ? (
            <>
              {cancelError ? (
                <Text accessibilityRole="alert" style={styles.cancelError}>
                  {cancelError.title} {cancelError.action}
                </Text>
              ) : null}
              <Button
                block
                variant="outline-light"
                pending={cancelling}
                pendingLabel="Cancelling…"
                onPress={() => confirmCancel(deposit)}
              >
                {`Cancel RSVP and get ${formatUsdc(deposit)} back`}
              </Button>
              <Text style={styles.small}>You can cancel until {fmtDayTime(deadline)}.</Text>
            </>
          ) : (
            <Text style={styles.small}>
              Free cancellation ended {fmtDayTime(deadline)}. Your deposit stays locked until the event.
            </Text>
          )}
        </View>
      ) : null}
    </Shell>
  )
}

/** Google Calendar's "add event" page; Android hands it to the Calendar app when installed. */
function calendarUrl(e: { title: string; start: number; end: number; place: string; event: string }) {
  const stamp = (t: number) => new Date(t * 1000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${stamp(e.start)}/${stamp(e.end)}`,
    location: e.place,
    details: `https://${showup.appDomain}/e/${e.event}`,
  })
  return `https://calendar.google.com/calendar/render?${p.toString()}`
}

function Chip({ icon, label, onPress }: { icon: 'pin' | 'calendar'; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [styles.chip, pressed && { opacity: 0.7 }]}
    >
      <Icon name={icon} size={18} tint={color.paper} />
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  )
}

function Shell({ children, notice }: { children?: React.ReactNode; notice?: string }) {
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.page}>
      <Bars dark />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={styles.top}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to your tickets"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={styles.back}
          >
            <Icon name="back" tint={color.paper} />
          </Pressable>
          <Text style={styles.topTitle}>Your ticket</Text>
        </View>
        {notice ? (
          <View style={{ padding: 20 }}>
            <EmptyState dark line={notice} />
          </View>
        ) : (
          children
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.night },
  top: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontFamily: font.semibold, fontSize: 16, color: color.paper },
  band: {
    position: 'absolute',
    left: -70,
    right: -70,
    top: 250,
    height: 160,
    borderRadius: 80,
    backgroundColor: color.reliable,
    transform: [{ rotate: '-8deg' }],
  },
  tag: {
    alignSelf: 'center',
    width: 300,
    marginTop: 16,
    backgroundColor: color.paper,
    borderRadius: 28,
    paddingTop: 38,
    paddingHorizontal: 40,
    paddingBottom: 18,
  },
  slot: {
    position: 'absolute',
    left: 136,
    top: 14,
    width: 28,
    height: 12,
    borderRadius: 6,
    backgroundColor: color.night,
  },
  qrBox: { width: 220, height: 220, alignItems: 'center', justifyContent: 'center', gap: 12 },
  qrHint: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: color.quiet, textAlign: 'center' },
  qrNote: { fontFamily: font.bold, fontSize: 15, lineHeight: 21, color: color.ink, textAlign: 'center' },
  stamp: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: color.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginTop: 16 },
  name: { fontFamily: font.bold, fontSize: 16, color: color.ink, flexShrink: 1 },
  countdown: { fontFamily: font.regular, fontSize: 13, color: color.quiet },
  track: { height: 4, borderRadius: 2, backgroundColor: color.line, marginTop: 10, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: color.signal },
  perf: { marginTop: 18, marginHorizontal: -40, height: 2, justifyContent: 'center' },
  dashes: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14 },
  dash: { width: 7, height: 2, backgroundColor: color.outline },
  notch: { position: 'absolute', top: -10, width: 22, height: 22, borderRadius: 11, backgroundColor: color.night },
  foot: { flexDirection: 'row', gap: 10, marginTop: 16, marginHorizontal: -16 },
  footStrong: { fontFamily: font.bold, fontSize: 13, color: color.ink },
  footQuiet: { fontFamily: font.regular, fontSize: 13, color: color.quiet, marginTop: 1 },
  h1: { fontFamily: font.display, fontSize: 28, lineHeight: 30, color: color.paper },
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: color.lilac, marginTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 18 },
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingLeft: 13,
    paddingRight: 16,
  },
  chipText: { fontFamily: font.semibold, fontSize: 14, color: color.paper },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: color.lilac, textAlign: 'center', marginTop: 12 },
  cancelError: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: '#FF8A8C', marginBottom: 12 },
})
