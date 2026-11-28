// Creating an event: one transaction (create_event), then the off-chain parts (banner,
// details) as signed writes. Each step can be retried on its own after a failure.
import BN from "bn.js";
import { PublicKey, type Connection } from "@solana/web3.js";
import { bytesSha256 } from "@/lib/api/banner";
import type { EventDetails } from "@/lib/api/writes";
import { buildWriteMessage, sendSignedWrite } from "@/lib/auth/signedWrite";
import { env } from "@/lib/env";
import { eventPda } from "@/lib/solana/pdas";
import { getReadonlyProgram } from "@/lib/solana/program";
import { sendIxs, type SendingWallet } from "@/lib/solana/tx";
import bs58 from "bs58";

export type SignMessage = (m: Uint8Array) => Promise<Uint8Array>;

export async function createEventTx(
  wallet: SendingWallet,
  connection: Connection,
  args: { eventId: bigint; base: bigint; capacity: number; startTs: number; cancelDeadline: number; endTs: number; scannerKey?: PublicKey },
): Promise<PublicKey> {
  const host = wallet.publicKey;
  const ix = await getReadonlyProgram()
    .methods.createEvent(new BN(args.eventId.toString()), {
      baseDeposit: new BN(args.base.toString()),
      capacity: args.capacity,
      startTs: new BN(args.startTs),
      cancelDeadline: new BN(args.cancelDeadline),
      checkinCloseTs: new BN(args.endTs),
      scannerKey: args.scannerKey ?? host,
    })
    .accountsPartial({ host, mint: env.usdcMint })
    .instruction();
  await sendIxs(wallet, connection, [ix]);
  return eventPda(host, args.eventId);
}

async function readError(res: Response): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  return body.error ?? `Request failed (${res.status})`;
}

/** Uploads a photo (File) or imports a Luma cover (URL). Returns the public banner URL. */
export async function uploadBanner(
  opts: { wallet: PublicKey; signMessage: SignMessage; event: PublicKey } & ({ file: File } | { sourceUrl: string }),
): Promise<string> {
  const event = opts.event.toBase58();
  const form = new FormData();
  let payload: { event: string; sha256: string } | { event: string; sourceUrl: string };
  if ("file" in opts) {
    const bytes = new Uint8Array(await opts.file.arrayBuffer());
    payload = { event, sha256: await bytesSha256(bytes) };
    form.set("file", opts.file);
  } else {
    payload = { event, sourceUrl: opts.sourceUrl };
  }
  const message = await buildWriteMessage(env.appDomain, "banner", event, payload, Math.floor(Date.now() / 1000));
  const signature = bs58.encode(await opts.signMessage(new TextEncoder().encode(message)));
  form.set("request", JSON.stringify({ wallet: opts.wallet.toBase58(), message, signature, payload }));
  const res = await fetch("/api/banner", { method: "POST", body: form });
  if (!res.ok) throw new Error(await readError(res));
  return ((await res.json()) as { url: string }).url;
}

export async function saveDetails(opts: { wallet: PublicKey; signMessage: SignMessage; event: PublicKey; details: EventDetails }): Promise<void> {
  const res = await sendSignedWrite(`/api/events/${opts.event.toBase58()}`, {
    domain: env.appDomain,
    kind: "event",
    target: opts.event.toBase58(),
    wallet: opts.wallet.toBase58(),
    payload: opts.details,
    signMessage: opts.signMessage,
  });
  if (!res.ok) throw new Error(await readError(res));
}

/** Client-side check before upload (the server checks again). */
export async function checkPhoto(file: File): Promise<string | null> {
  if (!["image/jpeg", "image/png"].includes(file.type)) return "Banners must be JPG or PNG.";
  if (file.size > 5 * 1024 * 1024) return "That image is over 5 MB. Pick a smaller one.";
  try {
    const bmp = await createImageBitmap(file);
    const ok = bmp.width >= 1200 && bmp.height >= 675;
    const msg = `That image is ${bmp.width}×${bmp.height}. Banners need at least 1200×675.`;
    bmp.close();
    return ok ? null : msg;
  } catch {
    return "That file couldn't be read as an image.";
  }
}
