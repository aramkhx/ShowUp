// RSVP: derive the ticket key (one wallet signature), then send `register` (one approval).
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PublicKey, type Connection } from "@solana/web3.js";
import { env } from "@/lib/env";
import { getReadonlyProgram } from "@/lib/solana/program";
import { sendIxs, TxError, type SendingWallet } from "@/lib/solana/tx";
import { createTicketKey, type SignMessage } from "@/lib/ticket/key";

export async function rsvp(opts: {
  wallet: SendingWallet & { signMessage?: SignMessage };
  connection: Connection;
  eventPda: PublicKey;
}): Promise<string> {
  const { wallet, connection, eventPda } = opts;
  if (!wallet.signMessage) {
    throw new TxError({
      title: "This wallet can't sign messages.",
      action: "ShowUp needs that for your ticket. Try Phantom, Solflare or another Solana wallet.",
    });
  }
  const attendee = wallet.publicKey;
  const key = await createTicketKey(wallet.signMessage, env.appDomain, eventPda.toBase58(), attendee.toBase58());
  const ix = await getReadonlyProgram()
    .methods.register(new PublicKey(key.publicKey))
    .accountsPartial({
      attendee,
      event: eventPda,
      mint: env.usdcMint,
      attendeeToken: getAssociatedTokenAddressSync(env.usdcMint, attendee),
    })
    .instruction();
  return sendIxs(wallet, connection, [ix]);
}
