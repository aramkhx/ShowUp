// tickets.png, native: Upcoming/Past, "2 events coming up, 7.50 USDC locked", ticket cards
// with a poster stub, and Recently. Pull down to refresh.
import { dayOfMonth, fmtDayShort, fmtDayTime } from '@showup/shared/format'
import { formatUsdc } from '@showup/shared/money'
import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Image } from 'expo-image'
import { router, type Href } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { showup } from '@/constants/showup'
import { statusOf } from '@/features/showup/accounts'
import type { PosterColor } from '@/features/showup/supabase'
import { explain } from '@/features/showup/tx'
import { Bars } from '@/ui/Bars'
import { Button, EmptyState, ErrorNote, Skeleton } from '@/ui/Bits'
import { TabBar } from '@/ui/TabBar'
import { color, font } from '@/ui/theme'
import { loadMyTickets, resultLine, type MyTickets, type ResultRow, type TicketView } from './data'

type Tab = 'upcoming' | 'past'

const POSTER: { [c in PosterColor]: { bg: string; stripe: string; numerals: string } } = {
  blue: { bg: '#3A2BFF', stripe: '#FF6B2C', numerals: 'rgba(255,255,255,0.22)' },
  gold: { bg: '#FFD60A', stripe: '#17153B', numerals: 'rgba(23,21,59,0.2)' },
  night: { bg: '#17153B', stripe: '#FFD60A', numerals: 'rgba(255,255,255,0.2)' },
}

const findEvents = () => Linking.openURL(`https://${showup.appDomain}/`)

export function TicketsScreen() {
  const { account, disconnect } = useMobileWallet()
  const wallet = account!.publicKey
  const address = wallet.toBase58()
  const [tab, setTab] = useState<Tab>('upcoming')
  const q = useQuery({ queryKey: ['tickets', wallet.toBase58()], queryFn: () => loadMyTickets(wallet) })
  const mine = q.data
  const locked = mine?.upcoming.reduce((s, t) => s + BigInt(t.reg.deposit.toString()), 0n) ?? 0n

  return (
    <SafeAreaView edges={['top']} style={styles.page}>
      <Bars dark={false} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 140 }}
        refreshControl={
          <RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={color.ink} />
        }
      >
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            Tickets
          </Text>
          <View accessibilityRole="tablist" style={styles.tabs}>
            {(['upcoming', 'past'] as const).map((t) => (
              <Pressable
                key={t}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t }}
                onPress={() => setTab(t)}
                style={[styles.tab, tab === t && styles.tabOn]}
              >
                <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>
                  {t === 'upcoming' ? 'Upcoming' : 'Past'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {q.error ? (
          <View style={styles.pad}>
            <ErrorNote {...explain(q.error)} onRetry={() => void q.refetch()} />
          </View>
        ) : !mine ? (
          <View style={[styles.pad, { gap: 12 }]} accessibilityLabel="Loading tickets">
            <Skeleton style={{ height: 16, width: '66%' }} />
            <Skeleton style={{ height: 130, borderRadius: 24 }} />
            <Skeleton style={{ height: 130, borderRadius: 24 }} />
          </View>
        ) : tab === 'upcoming' ? (
          <>
            <Text style={styles.summary}>
              {mine.upcoming.length === 0
                ? 'Nothing coming up yet.'
                : `${mine.upcoming.length} event${mine.upcoming.length === 1 ? '' : 's'} coming up, ${formatUsdc(locked)} USDC locked`}
            </Text>
            {mine.upcoming.length === 0 ? (
              <View style={styles.pad}>
                <EmptyState
                  line="No tickets coming up. RSVP to an event on the ShowUp website and your ticket shows here."
                  action={
                    <Button size="md" onPress={findEvents}>
                      Find an event
                    </Button>
                  }
                />
              </View>
            ) : (
              <View style={{ gap: 12 }}>
                {mine.upcoming.map((t) => (
                  <TicketCard key={t.pda.toBase58()} t={t} />
                ))}
              </View>
            )}
            {mine.results.length ? (
              <>
                <Text style={styles.h2}>Recently</Text>
                <Results rows={mine.results.slice(0, 3)} />
              </>
            ) : null}
          </>
        ) : (
          <Past mine={mine} />
        )}
        <View style={styles.account}>
          <Text style={styles.accountText}>
            Connected as {address.slice(0, 4)}…{address.slice(-4)}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => void disconnect()} style={styles.disconnect}>
            <Text style={styles.disconnectText}>Disconnect</Text>
          </Pressable>
        </View>
      </ScrollView>
      <TabBar active="tickets" />
    </SafeAreaView>
  )
}

function TicketCard({ t }: { t: TicketView }) {
  const start = t.chain.startTs.toNumber()
  const poster = POSTER[t.details?.poster_color ?? 'blue']
  const photo = t.details?.banner_url ?? null
  const place = [t.details?.place, t.details?.place_detail].filter(Boolean).join(', ')
  const pda = t.pda.toBase58()
  return (
    <View style={styles.card}>
      <View style={[styles.stub, { backgroundColor: photo ? color.ink : poster.bg }]} accessibilityElementsHidden>
        {photo ? (
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <>
            <View style={[styles.stripe, { backgroundColor: poster.stripe }]} />
            <Text style={[styles.numerals, { color: poster.numerals }]}>{dayOfMonth(start)}</Text>
          </>
        )}
      </View>
      <View style={[styles.notch, { top: -11 }]} />
      <View style={[styles.notch, { bottom: -11 }]} />
      <View style={styles.perf}>
        {Array.from({ length: 11 }, (_, i) => (
          <View key={i} style={styles.dash} />
        ))}
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.when}>{fmtDayTime(start)}</Text>
        <Text numberOfLines={1} style={styles.cardTitle}>
          {t.details?.title ?? 'Untitled event'}
        </Text>
        {place ? (
          <Text numberOfLines={1} style={styles.place}>
            {place}
          </Text>
        ) : null}
        <View style={styles.cardFoot}>
          <Text style={styles.locked}>
            <Text style={{ fontFamily: font.bold, color: color.ink }}>
              {formatUsdc(BigInt(t.reg.deposit.toString()))}
            </Text>{' '}
            USDC locked
          </Text>
          <Button size="sm" testID={`show-ticket-${pda}`} onPress={() => router.push(`/ticket/${pda}` as Href)}>
            Show ticket
          </Button>
        </View>
      </View>
    </View>
  )
}

function Results({ rows }: { rows: ResultRow[] }) {
  return (
    <View style={{ paddingHorizontal: 20 }}>
      {rows.map((r, i) => {
        const { text, delta } = resultLine(r)
        return (
          <View key={`${r.event_pda}-${i}`} style={[styles.resultRow, i < rows.length - 1 && styles.rowLine]}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.rowTitle}>
                {r.title}
              </Text>
              <Text style={styles.rowSub}>
                {r.at ? `${fmtDayShort(r.at)}, ` : ''}
                {text}
              </Text>
            </View>
            <Text
              style={[
                styles.delta,
                { color: delta > 0n ? color.signal : delta < 0n ? color.danger : color.quiet },
              ]}
            >
              {delta < 0n ? `−${formatUsdc(-delta)}` : `+${formatUsdc(delta)}`}
            </Text>
          </View>
        )
      })}
    </View>
  )
}

function Past({ mine }: { mine: MyTickets }) {
  if (!mine.waiting.length && !mine.results.length) {
    return (
      <View style={[styles.pad, { marginTop: 20 }]}>
        <EmptyState line="No past events yet." />
      </View>
    )
  }
  return (
    <>
      {mine.waiting.length ? (
        <>
          <Text style={styles.h2}>Waiting to be settled</Text>
          <View style={{ paddingHorizontal: 20 }}>
            {mine.waiting.map((t) => (
              <View key={t.pda.toBase58()} style={[styles.resultRow, styles.rowLine]}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.rowTitle}>
                    {t.details?.title ?? 'Untitled event'}
                  </Text>
                  <Text style={styles.rowSub}>
                    {fmtDayShort(t.chain.startTs.toNumber())},{' '}
                    {statusOf(t.chain) === 'cancelled' ? 'cancelled: full refund on its way' : 'the host settles soon'}
                  </Text>
                </View>
                <Text style={styles.waitLocked}>{formatUsdc(BigInt(t.reg.deposit.toString()))} locked</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
      {mine.results.length ? (
        <>
          <Text style={styles.h2}>Settled</Text>
          <Results rows={mine.results} />
        </>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.ground },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  title: { fontFamily: font.display, fontSize: 30, color: color.ink },
  tabs: { flexDirection: 'row', gap: 2, backgroundColor: color.paper, borderRadius: 14, padding: 4 },
  tab: { minHeight: 44, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' },
  tabOn: { backgroundColor: color.ink },
  tabText: { fontFamily: font.semibold, fontSize: 13.5, color: color.ink },
  tabTextOn: { fontFamily: font.bold, color: color.paper },
  pad: { marginHorizontal: 16, marginTop: 20 },
  summary: { fontFamily: font.regular, fontSize: 14, color: color.quiet, marginHorizontal: 20, marginTop: 18, marginBottom: 10 },
  h2: { fontFamily: font.bold, fontSize: 16, color: color.ink, marginHorizontal: 20, marginTop: 26, marginBottom: 4 },
  card: { marginHorizontal: 16, flexDirection: 'row', backgroundColor: color.paper, borderRadius: 24, overflow: 'hidden' },
  stub: { width: 92, overflow: 'hidden' },
  stripe: { position: 'absolute', left: -10, right: -10, top: 26, height: 12, transform: [{ rotate: '-8deg' }] },
  numerals: { position: 'absolute', right: -2, bottom: -18, fontFamily: font.band, fontSize: 96, lineHeight: 110 },
  notch: { position: 'absolute', left: 81, width: 22, height: 22, borderRadius: 11, backgroundColor: color.ground },
  perf: { position: 'absolute', left: 91, top: 14, bottom: 14, width: 2, justifyContent: 'space-between' },
  dash: { width: 2, height: 5, backgroundColor: '#D5D6E2' },
  cardBody: { flex: 1, paddingVertical: 16, paddingLeft: 20, paddingRight: 14 },
  when: { fontFamily: font.semibold, fontSize: 13.5, color: color.signal },
  cardTitle: { fontFamily: font.extrabold, fontSize: 18, color: color.ink, marginTop: 2 },
  place: { fontFamily: font.regular, fontSize: 13.5, color: color.quiet, marginTop: 2 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 12 },
  locked: { fontFamily: font.regular, fontSize: 13, color: color.quiet, flexShrink: 1 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: '#DCDDE7' },
  rowTitle: { fontFamily: font.bold, fontSize: 16, color: color.ink },
  rowSub: { fontFamily: font.regular, fontSize: 14, color: color.quiet, marginTop: 2 },
  delta: { fontFamily: font.extrabold, fontSize: 18 },
  account: { alignItems: 'center', marginTop: 36, gap: 2 },
  accountText: { fontFamily: font.regular, fontSize: 13.5, color: color.quiet },
  disconnect: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  disconnectText: { fontFamily: font.bold, fontSize: 14.5, color: color.ink },
  waitLocked: { fontFamily: font.regular, fontSize: 14, color: color.quiet },
})
