import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useLocalSearchParams } from 'expo-router'
import { ConnectScreen } from '@/features/connect/connect-screen'
import { TicketScreen } from '@/features/tickets/ticket-screen'

export default function Ticket() {
  const { event } = useLocalSearchParams<{ event: string }>()
  const { account } = useMobileWallet()
  return account ? <TicketScreen event={String(event)} /> : <ConnectScreen />
}
