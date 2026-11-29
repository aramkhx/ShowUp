// Sends instructions through Mobile Wallet Adapter, like the web app's sendIxs: simulate
// first (so nobody signs a transaction that would fail), then sign-and-send in the wallet
// app and wait for confirmation.
import { explainError, type Explained } from '@showup/shared/errors'
import { Transaction, type PublicKey, type TransactionInstruction } from '@solana/web3.js'
import { getConnection } from './program'

export type MwaSender = {
  publicKey: PublicKey
  signAndSendTransaction: (tx: Transaction, minContextSlot: number) => Promise<string>
}

export class TxError extends Error {
  constructor(
    public readonly explained: Explained,
    public readonly logs: string[] = [],
  ) {
    super(explained.title)
  }
}

export async function sendIxs(wallet: MwaSender, ixs: TransactionInstruction[]): Promise<string> {
  const connection = getConnection()
  const {
    context: { slot: minContextSlot },
    value: latest,
  } = await connection.getLatestBlockhashAndContext('confirmed')
  const tx = new Transaction({ feePayer: wallet.publicKey, ...latest }).add(...ixs)

  const sim = await connection.simulateTransaction(tx)
  if (sim.value.err) {
    const logs = sim.value.logs ?? []
    throw new TxError(explainError({ message: JSON.stringify(sim.value.err) + '\n' + logs.join('\n') }), logs)
  }

  try {
    const signature = await wallet.signAndSendTransaction(tx, minContextSlot)
    const res = await connection.confirmTransaction({ signature, ...latest }, 'confirmed')
    if (res.value.err) throw new Error(JSON.stringify(res.value.err))
    return signature
  } catch (e) {
    throw new TxError(explainError(e))
  }
}

/** Any error as plain copy. */
export const explain = (e: unknown): Explained => (e instanceof TxError ? e.explained : explainError(e))
