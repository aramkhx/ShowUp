// ShowUp settings for the Android app (EXPO_PUBLIC_* from .env.local, see .env.example).
// The program id, mint and app domain must match the web app.
import { PublicKey } from '@solana/web3.js'

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is not set. Copy mobile/.env.example to mobile/.env.local.`)
  return value
}

export const showup = {
  rpcUrl: process.env.EXPO_PUBLIC_RPC_URL || 'https://api.devnet.solana.com',
  chain: 'solana:devnet' as const,
  programId: new PublicKey(required('EXPO_PUBLIC_PROGRAM_ID', process.env.EXPO_PUBLIC_PROGRAM_ID)),
  usdcMint: new PublicKey(required('EXPO_PUBLIC_USDC_MINT', process.env.EXPO_PUBLIC_USDC_MINT)),
  appDomain: required('EXPO_PUBLIC_APP_DOMAIN', process.env.EXPO_PUBLIC_APP_DOMAIN),
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
}
