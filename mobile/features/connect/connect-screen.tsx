// connect-wallet.png, native: Mobile Wallet Adapter opens the wallet app on this phone.
// On a Seeker the built-in wallet is offered first ("Connect with Seeker"); it is also an
// MWA wallet, so both buttons use the same connect, and Android picks the wallet.
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useState } from 'react'
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Bands } from '@/ui/Bands'
import { StatusBar } from 'expo-status-bar'
import { NavigationBar } from 'expo-navigation-bar'
import { ChevronRight, PhoneGlyph, WalletGlyph } from '@/ui/Icon'
import { color, font } from '@/ui/theme'

const isSeeker =
  Platform.OS === 'android' && /seeker/i.test(String((Platform.constants as { Model?: string }).Model ?? ''))

export function ConnectScreen() {
  const { connect } = useMobileWallet()
  const insets = useSafeAreaInsets()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onConnect() {
    setBusy(true)
    setError(null)
    try {
      await connect()
    } catch (e) {
      const msg = String((e as Error)?.message ?? e)
      setError(
        /no installed wallet|ERROR_WALLET_NOT_FOUND|not found/i.test(msg)
          ? 'No Solana wallet app on this phone. Install Phantom or Solflare, then try again.'
          : /declin|reject|cancel/i.test(msg)
            ? 'You closed the request in your wallet. Nothing was shared, so you can try again.'
            : 'Your wallet didn’t connect. Try again, or pick another wallet.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <NavigationBar style="light" />
      <View style={styles.art}>
        <Bands />
        <SafeAreaView edges={['top']}>
          <Text style={styles.logo}>ShowUp</Text>
        </SafeAreaView>
      </View>
      <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
        <Text accessibilityRole="header" style={styles.title}>
          Connect your wallet
        </Text>
        <Text style={styles.text}>Connecting only shares your wallet address. No money moves until you RSVP.</Text>

        {isSeeker ? (
          <Pressable
            accessibilityRole="button"
            onPress={onConnect}
            disabled={busy}
            style={({ pressed }) => [styles.seeker, pressed && styles.pressed]}
          >
            <View style={styles.seekerIcon}>
              <PhoneGlyph />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.seekerTitle}>Connect with Seeker</Text>
              <Text style={styles.seekerSub}>One tap, with the wallet built into this phone</Text>
            </View>
            <View style={styles.seekerGo}>
              <ChevronRight tint={color.ink} />
            </View>
          </Pressable>
        ) : null}

        {isSeeker ? <Text style={styles.or}>Or use</Text> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Another wallet app. Phantom, Solflare or any Solana wallet on this phone"
          onPress={onConnect}
          disabled={busy}
          style={({ pressed }) => [styles.row, pressed && styles.pressed, busy && { opacity: 0.6 }]}
        >
          <View style={styles.rowIcon}>
            <WalletGlyph />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{busy ? 'Waiting for your wallet…' : 'Another wallet app'}</Text>
            <Text style={styles.rowSub}>Phantom, Solflare or any Solana wallet on this phone</Text>
          </View>
          <ChevronRight />
        </Pressable>

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="link"
          onPress={() => Linking.openURL('https://play.google.com/store/apps/details?id=app.phantom')}
          style={styles.noWallet}
        >
          <Text style={styles.noWalletText}>I don’t have a wallet yet</Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.night },
  art: { height: 300 },
  logo: { fontFamily: font.display, fontSize: 26, color: color.paper, marginLeft: 22, marginTop: 14 },
  sheet: {
    flex: 1,
    backgroundColor: color.paper,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 22,
    paddingTop: 26,
  },
  title: { fontFamily: font.display, fontSize: 30, lineHeight: 32, color: color.ink },
  text: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: color.quiet, marginTop: 10 },
  seeker: {
    marginTop: 22,
    minHeight: 96,
    borderRadius: 24,
    backgroundColor: color.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    overflow: 'hidden',
  },
  seekerIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: color.trusted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seekerTitle: { fontFamily: font.extrabold, fontSize: 17, color: color.paper },
  seekerSub: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: '#DAD9F2', marginTop: 3 },
  seekerGo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: color.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  or: { fontFamily: font.bold, fontSize: 13.5, color: color.quiet, marginTop: 22 },
  row: {
    marginTop: 14,
    minHeight: 76,
    borderRadius: 20,
    backgroundColor: color.ground,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 16,
  },
  rowIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: color.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontFamily: font.bold, fontSize: 16, color: color.ink },
  rowSub: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: color.quiet, marginTop: 2 },
  pressed: { transform: [{ scale: 0.98 }] },
  error: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: color.danger, marginTop: 14 },
  noWallet: {
    marginTop: 'auto',
    marginBottom: 28,
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  noWalletText: { fontFamily: font.bold, fontSize: 15, color: color.ink },
})
