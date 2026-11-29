import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MobileWalletProvider } from '@wallet-ui/react-native-web3js'
import { PropsWithChildren } from 'react'
import { showup } from '@/constants/showup'

// How ShowUp introduces itself in the wallet's connect prompt.
const identity = { name: 'ShowUp', uri: `https://${showup.appDomain}` }
const queryClient = new QueryClient()

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <MobileWalletProvider chain={showup.chain} endpoint={showup.rpcUrl} identity={identity}>
        {children}
      </MobileWalletProvider>
    </QueryClientProvider>
  )
}
