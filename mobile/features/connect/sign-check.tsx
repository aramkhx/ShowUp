// Temporary checkpoint screen (replaced by My tickets): proves MWA connect, a message
// signature (the same ticket-key message the web app uses) and the stack check.
import { deriveTicketKey, ticketKeyMessage } from '@showup/shared/ticket/key'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import bs58 from 'bs58'
import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { showup } from '@/constants/showup'
import { StackCheck } from '@/features/showup/stack-check'
import { color, font } from '@/ui/theme'

const DEMO_EVENT = 'G7xsM32grkhuYSVtsMD7RUydoRQjkP2nW4TanfouZwAm'

export function SignCheck() {
  const { account, signMessage, disconnect } = useMobileWallet()
  const [result, setResult] = useState<string | null>(null)
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.ground }}>
      <ScrollView contentContainerStyle={{ padding: 22, gap: 16 }}>
        <Text style={{ fontFamily: font.display, fontSize: 26, color: color.ink }}>Connected</Text>
        <Text testID="address" style={{ fontFamily: font.semibold, color: color.quiet }}>
          {account?.publicKey.toBase58()}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            try {
              const kp = await deriveTicketKey((m) => signMessage(m), showup.appDomain, DEMO_EVENT)
              setResult(
                `Signed "${ticketKeyMessage(showup.appDomain, DEMO_EVENT)}" → ticket key ${bs58.encode(kp.publicKey).slice(0, 10)}…`,
              )
            } catch (e) {
              setResult(`Sign failed: ${String((e as Error)?.message ?? e)}`)
            }
          }}
          style={{
            backgroundColor: color.ink,
            borderRadius: 18,
            minHeight: 56,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontFamily: font.bold, color: color.paper, fontSize: 16 }}>Sign the ticket-key message</Text>
        </Pressable>
        {result ? <Text style={{ fontFamily: font.regular, color: color.ink }}>{result}</Text> : null}
        <View style={{ backgroundColor: color.paper, borderRadius: 20, padding: 16 }}>
          <StackCheck />
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => disconnect()}
          style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}
        >
          <Text style={{ fontFamily: font.bold, color: color.ink }}>Disconnect</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  )
}
