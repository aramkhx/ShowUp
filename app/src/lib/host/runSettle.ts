// Runs a settle plan: one transaction per step (see settleSteps), all signed in one wallet
// prompt when the wallet supports signAllTransactions, then sent in order. A failure stops
// the run; running it again re-plans from chain state and finishes what's left.
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PublicKey, Transaction, type Connection, type TransactionInstruction } from "@solana/web3.js";
import { fetchConfig } from "@/lib/solana/accounts";
import { explainError } from "@/lib/solana/errors";
import { profilePda, regPda, vaultPda } from "@/lib/solana/pdas";
import { getReadonlyProgram } from "@/lib/solana/program";
import { sendIxs, TxError, type SendingWallet } from "@/lib/solana/tx";
import type { Step } from "@/lib/host/settle";

export type SettleWallet = SendingWallet & {
  signAllTransactions?: <T extends Transaction>(txs: T[]) => Promise<T[]>;
};

export type SettleProgress = { done: number; total: number; step: Step | null };

/** Instructions for one settle step. Also used by an attendee claiming their own payout. */
export async function stepIxs(step: Step, ctx: { caller: PublicKey; event: PublicKey; host: PublicKey; mint: PublicKey; treasury: PublicKey }) {
  const program = getReadonlyProgram();
  const { caller, event, host, mint, treasury } = ctx;
  const vault = vaultPda(event);
  switch (step.kind) {
    case "finalize":
      return [await program.methods.finalize().accountsPartial({ event, treasury, mint, vault }).instruction()];
    case "close":
      return [await program.methods.closeEvent().accountsPartial({ host, event, treasury, mint, vault }).instruction()];
    case "claim":
      return Promise.all(
        step.attendees.map((a) => {
          const attendee = new PublicKey(a);
          return program.methods
            .claim()
            .accountsPartial({
              caller,
              attendee,
              event,
              mint,
              vault,
              attendeeToken: getAssociatedTokenAddressSync(mint, attendee, true),
              registration: regPda(event, attendee),
              profile: profilePda(attendee),
            })
            .instruction();
        }),
      );
    case "noShow":
      return Promise.all(
        step.attendees.map((a) => {
          const attendee = new PublicKey(a);
          return program.methods
            .markNoShow()
            .accountsPartial({ caller, event, registration: regPda(event, attendee), profile: profilePda(attendee) })
            .instruction();
        }),
      );
  }
}

export async function runSettle(opts: {
  wallet: SettleWallet;
  connection: Connection;
  event: PublicKey;
  host: PublicKey;
  mint: PublicKey;
  steps: Step[];
  onProgress: (p: SettleProgress) => void;
}): Promise<void> {
  const { wallet, connection, event, host, mint, steps, onProgress } = opts;
  const { treasury } = await fetchConfig();
  const ctx = { caller: wallet.publicKey, event, host, mint, treasury };
  const ixs: TransactionInstruction[][] = [];
  for (const s of steps) ixs.push(await stepIxs(s, ctx));
  const total = steps.length;
  onProgress({ done: 0, total, step: steps[0] ?? null });

  // No batch signing: one approval per transaction, each simulated first.
  if (!wallet.signAllTransactions || total === 1) {
    for (let i = 0; i < total; i++) {
      await sendIxs(wallet, connection, ixs[i]);
      onProgress({ done: i + 1, total, step: steps[i + 1] ?? null });
    }
    return;
  }

  const latest = await connection.getLatestBlockhash("confirmed");
  const unsigned = ixs.map((list) => new Transaction({ feePayer: wallet.publicKey, ...latest }).add(...list));
  let signed: Transaction[];
  try {
    signed = await wallet.signAllTransactions(unsigned);
  } catch (e) {
    throw new TxError(explainError(e), [], e);
  }
  // Later steps depend on earlier ones (claims need finalize), so each waits for the one
  // before it; preflight runs at send time, against the state the previous step left.
  for (let i = 0; i < total; i++) {
    try {
      const sig = await connection.sendRawTransaction(signed[i].serialize(), { preflightCommitment: "confirmed" });
      const res = await connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
      if (res.value.err) throw new Error(JSON.stringify(res.value.err));
    } catch (e) {
      const logs = (e as { logs?: string[] }).logs ?? [];
      throw new TxError(explainError({ message: String((e as Error)?.message ?? e) + "\n" + logs.join("\n") }), logs, e);
    }
    onProgress({ done: i + 1, total, step: steps[i + 1] ?? null });
  }
}
