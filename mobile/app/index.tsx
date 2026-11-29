import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { ConnectScreen } from '@/features/connect/connect-screen'
import { TicketsScreen } from '@/features/tickets/tickets-screen'

export default function Home() {
  const { account } = useMobileWallet()
  return account ? <TicketsScreen /> : <ConnectScreen />
}
