import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { ConnectScreen } from '@/features/connect/connect-screen'
import { SignCheck } from '@/features/connect/sign-check'

export default function Home() {
  const { account } = useMobileWallet()
  return account ? <SignCheck /> : <ConnectScreen />
}
