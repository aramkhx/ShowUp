// Sends instructions through the connected wallet: simulate first (so the user never
// signs a transaction that would fail), then send and confirm.
import {
  Transaction,
  type Connection,
  type PublicKey,
  type SendOptions,
  type Signer,
  type TransactionInstruction,
} from "@solana/web3.js";
import { explainError, type Explained } from "@/lib/solana/errors";

export type SendingWallet = {
  publicKey: PublicKey;
  sendTransaction(tx: Transaction, connection: Connection, options?: SendOptions & { signers?: Signer[] }): Promise<string>;
};

export class TxError extends Error {
  constructor(
    public readonly explained: Explained,
    public readonly logs: string[] = [],
    public readonly cause?: unknown,
  ) {
    super(explained.title);
  }
}

export async function sendIxs(
  wallet: SendingWallet,
  connection: Connection,
  ixs: TransactionInstruction[],
  signers: Signer[] = [],
): Promise<string> {
  const latest = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: wallet.publicKey, ...latest }).add(...ixs);
  if (signers.length) tx.partialSign(...signers);

  const sim = await connection.simulateTransaction(tx);
  if (sim.value.err) {
    const logs = sim.value.logs ?? [];
    throw new TxError(explainError({ message: JSON.stringify(sim.value.err) + "\n" + logs.join("\n") }), logs);
  }

  try {
    const sig = await wallet.sendTransaction(tx, connection, { signers, skipPreflight: true });
    const res = await connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
    if (res.value.err) throw new Error(JSON.stringify(res.value.err));
    return sig;
  } catch (e) {
    if (e instanceof TxError) throw e;
    throw new TxError(explainError(e), [], e);
  }
}
