import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { ConnectScreen } from '@/features/connect/connect-screen'
import { HostingScreen } from '@/features/door/hosting-screen'

export default function Hosting() {
  const { account } = useMobileWallet()
  return account ? <HostingScreen /> : <ConnectScreen />
}
