// Seeds demo events on devnet (from the verified demo host) with their Supabase details,
// matching the designs. Idempotent: skips titles that are already live.
//   pnpm --filter @showup/app seed-demo
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";

config({ path: resolve(import.meta.dirname, "../.env.local") });

const { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, VersionedTransaction, sendAndConfirmTransaction } =
  await import("@solana/web3.js");
const BN = (await import("bn.js")).default;
const { createClient } = await import("@supabase/supabase-js");
const { env } = await import("../src/lib/env.ts");
const { getConnection, getProgram } = await import("../src/lib/solana/program.ts");
const { eventPda, randomEventId } = await import("../src/lib/solana/pdas.ts");
const { fetchEvent, statusOf } = await import("../src/lib/solana/accounts.ts");

const ROOT = resolve(import.meta.dirname, "../..");
const loadKey = (p: string) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, "utf8"))));
const host = loadKey(resolve(ROOT, "program/keys/demo-host.json"));
const admin = loadKey(resolve(process.env.HOME!, ".config/solana/id.json"));
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const connection = getConnection();

const wallet = {
  publicKey: host.publicKey,
  async signTransaction<T extends InstanceType<typeof Transaction> | InstanceType<typeof VersionedTransaction>>(tx: T) {
    if (tx instanceof VersionedTransaction) tx.sign([host]);
    else (tx as InstanceType<typeof Transaction>).partialSign(host);
    return tx;
  },
  async signAllTransactions<T extends InstanceType<typeof Transaction> | InstanceType<typeof VersionedTransaction>>(txs: T[]) {
    for (const tx of txs) await wallet.signTransaction(tx);
    return txs;
  },
};
const program = getProgram(wallet);

/** Local date `days` from today at hh:mm, as unix seconds. */
function at(days: number, hh: number, mm: number): number {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hh, mm, 0, 0);
  return Math.floor(d.getTime() / 1000);
}

const USDC = 1_000_000;
const DEMO = [
  {
    title: "Anchor Night",
    description:
      "Write and deploy your first Solana program with Anchor. Bring a laptop with Rust installed. We'll go from an empty folder to a program on devnet in two hours, with mentors walking the room. Pizza at 19:30.",
    place: "Room 204",
    place_detail: "Engineering faculty, 2nd floor",
    poster_color: "blue",
    base: 5 * USDC,
    capacity: 60,
    start: at(3, 18, 30),
    end: at(3, 21, 0),
    doors: at(3, 18, 15),
  },
  {
    title: "Rust study group, week 4",
    description: "Lifetimes and borrowing, with exercises. Bring the questions you got stuck on last week.",
    place: "Library room 3",
    place_detail: "Main library",
    poster_color: "gold",
    base: 2 * USDC,
    capacity: 20,
    start: at(5, 10, 0),
    end: at(5, 12, 0),
  },
  {
    title: "Pitch practice night",
    description: "Three minutes, one slide, real feedback. Sign up to pitch at the door or just come to listen.",
    place: "Innovation Hub",
    place_detail: "Ground floor",
    poster_color: "night",
    base: 5 * USDC,
    capacity: 30,
    start: at(7, 17, 0),
    end: at(7, 19, 0),
  },
  {
    title: "Builders meetup",
    description: "Demos from student teams building on Solana, then drinks on the roof. Show us what you shipped this term.",
    place: "Rooftop café",
    place_detail: "Student Union",
    poster_color: "blue",
    banner: "design/html/assets/builders-meetup.jpg",
    base: 10 * USDC,
    capacity: 80,
    start: at(9, 19, 0),
    end: at(9, 22, 0),
  },
] as const;

async function main() {
  console.log(`Demo host ${host.publicKey.toBase58()} on ${env.cluster}`);

  // SOL for event + vault rent (returned when events close).
  const balance = await connection.getBalance(host.publicKey);
  if (balance < 0.1 * LAMPORTS_PER_SOL) {
    await sendAndConfirmTransaction(
      connection,
      new Transaction().add(
        SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: host.publicKey, lamports: 0.1 * LAMPORTS_PER_SOL - balance }),
      ),
      [admin],
    );
  }

  await sb.from("profiles").upsert({ wallet: host.publicKey.toBase58(), display_name: "Campus Solana Club" });

  const { data: existing } = await sb.from("events").select("event_pda,title").eq("host", host.publicKey.toBase58());
  for (const e of DEMO) {
    const live = [];
    for (const row of (existing ?? []).filter((r) => r.title === e.title)) {
      const chain = await fetchEvent(new PublicKey(row.event_pda));
      if (chain && statusOf(chain) === "open" && chain.startTs.toNumber() > Date.now() / 1000) live.push(row.event_pda);
    }
    if (live.length) {
      console.log(`  skip "${e.title}" (live: ${live[0]})`);
      continue;
    }

    const id = randomEventId();
    const pda = eventPda(host.publicKey, id);
    await program.methods
      .createEvent(new BN(id.toString()), {
        baseDeposit: new BN(e.base),
        capacity: e.capacity,
        startTs: new BN(e.start),
        cancelDeadline: new BN(e.start - 24 * 3600),
        checkinCloseTs: new BN(e.end),
        scannerKey: host.publicKey,
      })
      .accountsPartial({ host: host.publicKey, mint: env.usdcMint })
      .rpc();

    let banner_url: string | null = null;
    if ("banner" in e) {
      const path = `${pda.toBase58()}.jpg`;
      const up = await sb.storage
        .from("banners")
        .upload(path, readFileSync(resolve(ROOT, e.banner)), { contentType: "image/jpeg", upsert: true });
      if (up.error) throw new Error(up.error.message);
      banner_url = sb.storage.from("banners").getPublicUrl(path).data.publicUrl;
    }

    const { error } = await sb.from("events").upsert({
      event_pda: pda.toBase58(),
      host: host.publicKey.toBase58(),
      title: e.title,
      description: e.description,
      place: e.place,
      place_detail: e.place_detail,
      doors_at: "doors" in e ? new Date(e.doors * 1000).toISOString() : null,
      ends_at: new Date(e.end * 1000).toISOString(),
      banner_url,
      banner_focus_y: 0.5,
      poster_color: e.poster_color,
    });
    if (error) throw new Error(error.message);
    console.log(`  created "${e.title}" ${pda.toBase58()}`);
    await new Promise((r) => setTimeout(r, 400)); // gentle on the public RPC
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
