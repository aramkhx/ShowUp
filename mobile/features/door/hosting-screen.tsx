// The Door tab: events this wallet hosts that still take check-ins, each opening the door
// scanner. Creating and settling events stays on the ShowUp website.
import { fmtDayTime } from '@showup/shared/format'
import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { router, type Href } from 'expo-router'
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { showup } from '@/constants/showup'
import { explain } from '@/features/showup/tx'
import { Bars } from '@/ui/Bars'
import { Button, EmptyState, ErrorNote, Skeleton } from '@/ui/Bits'
import { TabBar } from '@/ui/TabBar'
import { color, font } from '@/ui/theme'
import { CHECK_IN_OPENS_BEFORE, eventTitle, loadHostedEvents } from './door-data'

export function HostingScreen() {
  const { account } = useMobileWallet()
  const host = account!.publicKey
  const q = useQuery({ queryKey: ['hosted', host.toBase58()], queryFn: () => loadHostedEvents(host) })
  const now = Math.floor(Date.now() / 1000)

  return (
    <SafeAreaView edges={['top']} style={styles.page}>
      <Bars dark={false} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 140 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
      >
        <Text accessibilityRole="header" style={styles.title}>
          Door
        </Text>
        <Text style={styles.lead}>Scan tickets at events you host. Check-in opens 2 hours before the start.</Text>
        {q.error ? (
          <View style={styles.pad}>
            <ErrorNote {...explain(q.error)} onRetry={() => void q.refetch()} />
          </View>
        ) : !q.data ? (
          <View style={[styles.pad, { gap: 12 }]}>
            <Skeleton style={{ height: 120, borderRadius: 24 }} />
          </View>
        ) : q.data.length === 0 ? (
          <View style={styles.pad}>
            <EmptyState
              line="Events you host show here. Create one on the ShowUp website with this wallet."
              action={
                <Button size="md" onPress={() => void Linking.openURL(`https://${showup.appDomain}/host/new`)}>
                  Create an event
                </Button>
              }
            />
          </View>
        ) : (
          <View style={{ gap: 12, marginTop: 18 }}>
            {q.data.map((e) => {
              const start = e.chain.startTs.toNumber()
              const open = now >= start - CHECK_IN_OPENS_BEFORE
              const pda = e.pda.toBase58()
              return (
                <View key={pda} style={styles.card}>
                  <Text style={styles.when}>{fmtDayTime(start)}</Text>
                  <Text numberOfLines={1} style={styles.cardTitle}>
                    {eventTitle(e.details)}
                  </Text>
                  <Text style={styles.meta}>
                    {e.chain.attendedCount} of {e.chain.registeredCount} in
                    {open ? ', check-in is open' : ', check-in opens 2 hours before'}
                  </Text>
                  <Button
                    size="md"
                    testID={`open-door-${pda}`}
                    onPress={() => router.push(`/door/${pda}` as Href)}
                    style={{ marginTop: 14 }}
                  >
                    Open door scanner
                  </Button>
                </View>
              )
            })}
          </View>
        )}
      </ScrollView>
      <TabBar active="door" />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.ground },
  title: { fontFamily: font.display, fontSize: 30, color: color.ink, marginHorizontal: 20, marginTop: 16 },
  lead: { fontFamily: font.regular, fontSize: 14.5, lineHeight: 20, color: color.quiet, marginHorizontal: 20, marginTop: 6 },
  pad: { marginHorizontal: 16, marginTop: 20 },
  card: { marginHorizontal: 16, backgroundColor: color.paper, borderRadius: 24, padding: 20 },
  when: { fontFamily: font.semibold, fontSize: 13.5, color: color.signal },
  cardTitle: { fontFamily: font.extrabold, fontSize: 19, color: color.ink, marginTop: 2 },
  meta: { fontFamily: font.regular, fontSize: 14, color: color.quiet, marginTop: 4 },
})
