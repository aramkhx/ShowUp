// ShowUp program client for the phone: the same IDL as the web app (@showup/shared).
import { AnchorProvider, Program, type Idl } from '@anchor-lang/core'
import { Connection, Keypair, type PublicKey, type Transaction, type VersionedTransaction } from '@solana/web3.js'
import idl from '@showup/shared/idl/showup.json'
import type { Showup } from '@showup/shared/idl/showup'
import { configPda } from '@showup/shared/pdas'
import { showup } from '@/constants/showup'

export type ShowupProgram = Program<Showup>

type AnchorWalletLike = {
  publicKey: PublicKey
  signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>
  signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>
}

let connection: Connection | null = null
export function getConnection(): Connection {
  connection ??= new Connection(showup.rpcUrl, { commitment: 'confirmed' })
  return connection
}

/** For reads and building instructions; signing goes through Mobile Wallet Adapter. */
export function getReadonlyProgram(): ShowupProgram {
  const nobody = Keypair.generate().publicKey
  const wallet: AnchorWalletLike = {
    publicKey: nobody,
    signTransaction: () => Promise.reject(new Error('read-only program cannot sign')),
    signAllTransactions: () => Promise.reject(new Error('read-only program cannot sign')),
  }
  const provider = new AnchorProvider(getConnection(), wallet, { commitment: 'confirmed' })
  const withAddress = { ...(idl as object), address: showup.programId.toBase58() }
  return new Program(withAddress as unknown as Idl, provider) as unknown as ShowupProgram
}

/** The stack check: fetch and decode ShowUp's devnet Config account. */
export async function fetchConfig() {
  return getReadonlyProgram().account.config.fetch(configPda(showup.programId))
}
