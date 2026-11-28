// Ticket-side transactions: cancel an RSVP, rebind a ticket key.
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PublicKey, type Connection } from "@solana/web3.js";
import { env } from "@/lib/env";
import { regPda } from "@/lib/solana/pdas";
import { getReadonlyProgram } from "@/lib/solana/program";
import { sendIxs, type SendingWallet } from "@/lib/solana/tx";

export async function cancelRsvp(wallet: SendingWallet, connection: Connection, eventPda: PublicKey): Promise<string> {
  const attendee = wallet.publicKey;
  const ix = await getReadonlyProgram()
    .methods.cancelRegistration()
    .accountsPartial({
      attendee,
      event: eventPda,
      mint: env.usdcMint,
      attendeeToken: getAssociatedTokenAddressSync(env.usdcMint, attendee),
      registration: regPda(eventPda, attendee),
    })
    .instruction();
  return sendIxs(wallet, connection, [ix]);
}

export async function rebindTicketKey(
  wallet: SendingWallet,
  connection: Connection,
  eventPda: PublicKey,
  newTicketPubkey: Uint8Array,
): Promise<string> {
  const ix = await getReadonlyProgram()
    .methods.updateTicketKey(new PublicKey(newTicketPubkey))
    .accountsPartial({ attendee: wallet.publicKey, event: eventPda, registration: regPda(eventPda, wallet.publicKey) })
    .instruction();
  return sendIxs(wallet, connection, [ix]);
}

/** A calendar file for the event (Add to calendar). */
export function icsFor(e: { title: string; start: number; end: number; place: string; url: string }): string {
  const stamp = (t: number) => new Date(t * 1000).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ShowUp//EN",
    "BEGIN:VEVENT",
    `UID:${e.url}`,
    `DTSTAMP:${stamp(Math.floor(Date.now() / 1000))}`,
    `DTSTART:${stamp(e.start)}`,
    `DTEND:${stamp(e.end)}`,
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(e.place)}`,
    `URL:${e.url}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
