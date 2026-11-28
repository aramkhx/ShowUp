// check_in signed by the door phone's scanner key (it also pays the fee).
import { SystemProgram, Transaction, type Connection, type Keypair, type PublicKey } from "@solana/web3.js";
import { explainError } from "@/lib/solana/errors";
import { regPda } from "@/lib/solana/pdas";
import { getReadonlyProgram } from "@/lib/solana/program";
import { sendIxs, TxError, type SendingWallet } from "@/lib/solana/tx";
import { SCANNER_TOP_UP_LAMPORTS } from "@/lib/scanner/key";

export async function checkInWithScanner(connection: Connection, scanner: Keypair, event: PublicKey, attendee: PublicKey): Promise<string> {
  const ix = await getReadonlyProgram()
    .methods.checkIn()
    .accountsPartial({ checker: scanner.publicKey, event, registration: regPda(event, attendee) })
    .instruction();
  const latest = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: scanner.publicKey, ...latest }).add(ix);
  tx.sign(scanner);
  try {
    // Preflight simulates first, so a failing check-in never lands.
    const sig = await connection.sendRawTransaction(tx.serialize(), { preflightCommitment: "confirmed" });
    const res = await connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
    if (res.value.err) throw new Error(JSON.stringify(res.value.err));
    return sig;
  } catch (e) {
    const logs = (e as { logs?: string[] }).logs ?? [];
    throw new TxError(explainError({ message: String((e as Error)?.message ?? e) + "\n" + logs.join("\n") }), logs, e);
  }
}

/** One host approval: point the event at this phone's key and give it fee money. */
export async function setUpScanner(
  wallet: SendingWallet,
  connection: Connection,
  event: PublicKey,
  scanner: PublicKey,
  opts: { setKey: boolean; topUp: boolean },
): Promise<string> {
  const ixs = [];
  if (opts.setKey) {
    ixs.push(await getReadonlyProgram().methods.setScannerKey(scanner).accountsPartial({ host: wallet.publicKey, event }).instruction());
  }
  if (opts.topUp) {
    ixs.push(SystemProgram.transfer({ fromPubkey: wallet.publicKey, toPubkey: scanner, lamports: SCANNER_TOP_UP_LAMPORTS }));
  }
  return sendIxs(wallet, connection, ixs);
}
