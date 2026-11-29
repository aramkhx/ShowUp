import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useLocalSearchParams } from 'expo-router'
import { ConnectScreen } from '@/features/connect/connect-screen'
import { DoorScreen } from '@/features/door/door-screen'

export default function Door() {
  const { event } = useLocalSearchParams<{ event: string }>()
  const { account } = useMobileWallet()
  return account ? <DoorScreen event={String(event)} /> : <ConnectScreen />
}
