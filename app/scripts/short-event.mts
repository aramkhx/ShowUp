// DEV ONLY (devnet): a short event to try the door scanner and settle end to end.
// Check-in is open right away and closes after --minutes (default 6). Creates --people
// test attendees (default 4), funds them with test SOL and test USDC, gives them names,
// and RSVPs them; --checkin N checks the first N in (as the host). Their test wallets and
// ticket keys are written to --out (keep it outside the repo) so codes can be generated:
//   pnpm --filter @showup/app exec tsx scripts/short-event.mts --out /path/short.json
//   pnpm --filter @showup/app exec tsx scripts/short-event.mts --code /path/short.json <index>
//   pnpm --filter @showup/app exec tsx scripts/short-event.mts --serve /path/short.json
//     shows every attendee's rotating ticket QR at http://localhost:3200, to scan off a screen.
// --event <pda> skips creating one and RSVPs the test attendees to an existing event instead
// (for example one your own wallet hosts, to try the Android door scanner with it).
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { config } from "dotenv";

config({ path: resolve(import.meta.dirname, "../.env.local") });

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    host: { type: "string", default: resolve(import.meta.dirname, "../../program/keys/demo-host.json") },
    minutes: { type: "string", default: "6" },
    people: { type: "string", default: "4" },
    checkin: { type: "string", default: "0" },
    out: { type: "string" },
    code: { type: "string" },
    event: { type: "string" },
    serve: { type: "string" },
  },
});

const bs58 = (await import("bs58")).default;
const nacl = (await import("tweetnacl")).default;
const { encodeTicketCode, windowAt } = await import("../src/lib/ticket/code.ts");

if (values.code) {
  // Print a fresh ticket code for attendee <index>.
  const saved = JSON.parse(readFileSync(values.code, "utf8")) as { event: string; people: { wallet: string; ticketSecret: string }[] };
  const p = saved.people[Number(positionals[0] ?? 0)];
  console.log(encodeTicketCode(saved.event, p.wallet, windowAt(Date.now() / 1000), bs58.decode(p.ticketSecret)));
  process.exit(0);
}

if (values.serve) {
  // A page of live ticket QRs (new code every 15 s), for scanning with a door phone.
  const QRCode = (await import("qrcode")).default;
  const { createServer } = await import("node:http");
  const saved = JSON.parse(readFileSync(values.serve, "utf8")) as { event: string; people: { name: string; wallet: string; ticketSecret: string }[] };
  createServer(async (_req, res) => {
    const w = windowAt(Date.now() / 1000);
    const cards = await Promise.all(
      saved.people.map(async (p) => {
        const svg = await QRCode.toString(encodeTicketCode(saved.event, p.wallet, w, bs58.decode(p.ticketSecret)), { type: "svg", margin: 2, width: 260 });
        return `<figure style="margin:0;background:#fff;border-radius:20px;padding:12px;text-align:center">${svg}<figcaption style="font:600 16px system-ui">${p.name}</figcaption></figure>`;
      }),
    );
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><meta http-equiv="refresh" content="3"><title>Door test tickets</title><body style="margin:0;padding:20px;background:#0F0E2A;display:flex;flex-wrap:wrap;gap:20px">${cards.join("")}</body>`);
  }).listen(3200, () => console.log("ticket QRs at http://localhost:3200"));
  await new Promise(() => {});
}

const { Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction, VersionedTransaction, sendAndConfirmTransaction } = await import("@solana/web3.js");
const { getOrCreateAssociatedTokenAccount, mintTo } = await import("@solana/spl-token");
const BN = (await import("bn.js")).default;
const { createClient } = await import("@supabase/supabase-js");
const { env } = await import("../src/lib/env.ts");
const { getConnection, getProgram } = await import("../src/lib/solana/program.ts");
const { eventPda, randomEventId } = await import("../src/lib/solana/pdas.ts");

if (env.cluster !== "devnet" && env.cluster !== "localnet") throw new Error("Dev script: devnet or localnet only.");
if (!values.out) throw new Error("Pass --out <file> for the attendees' ticket keys (keep it outside the repo).");

const loadKey = (p: string) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, "utf8"))));
const existing = values.event ? new (await import("@solana/web3.js")).PublicKey(values.event) : null;
const host = loadKey(values.host!);
const admin = loadKey(resolve(process.env.HOME!, ".config/solana/id.json"));
const mintAuthority = Keypair.fromSecretKey(bs58.decode(process.env.FAUCET_MINT_AUTHORITY!));
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const connection = getConnection();

type AnyTx = InstanceType<typeof Transaction> | InstanceType<typeof VersionedTransaction>;
function walletFor(kp: InstanceType<typeof Keypair>) {
  const w = {
    publicKey: kp.publicKey,
    async signTransaction<T extends AnyTx>(tx: T) {
      if (tx instanceof VersionedTransaction) tx.sign([kp]);
      else (tx as InstanceType<typeof Transaction>).partialSign(kp);
      return tx;
    },
    async signAllTransactions<T extends AnyTx>(txs: T[]) {
      for (const tx of txs) await w.signTransaction(tx);
      return txs;
    },
  };
  return w;
}

const NAMES = ["Dana Kim", "Adaeze Nwosu", "Daniel Okoro", "Sara Mensah", "Leo Park", "Mina Haddad"];
const now = Math.floor(Date.now() / 1000);
const start = now + 75;
const close = now + Number(values.minutes) * 60;
const people = Array.from({ length: Number(values.people) }, (_, i) => ({ kp: Keypair.generate(), ticket: nacl.sign.keyPair(), name: NAMES[i % NAMES.length] }));

// SOL: host for rent, attendees for registration rent + fees.
const fund = new Transaction();
if (!existing && (await connection.getBalance(host.publicKey)) < 0.05 * LAMPORTS_PER_SOL) {
  fund.add(SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: host.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL }));
}
for (const p of people) fund.add(SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: p.kp.publicKey, lamports: 0.01 * LAMPORTS_PER_SOL }));
await sendAndConfirmTransaction(connection, fund, [admin]);

const id = randomEventId();
const event = existing ?? eventPda(host.publicKey, id);
if (!existing) {
await getProgram(walletFor(host))
  .methods.createEvent(new BN(id.toString()), {
    baseDeposit: new BN(2_000_000),
    capacity: 20,
    startTs: new BN(start),
    cancelDeadline: new BN(start - 30),
    checkinCloseTs: new BN(close),
    scannerKey: host.publicKey,
  })
  .accountsPartial({ host: host.publicKey, mint: env.usdcMint })
  .rpc();
await sb.from("events").upsert({
  event_pda: event.toBase58(),
  host: host.publicKey.toBase58(),
  title: "Door test",
  description: "A short devnet event for trying the door scanner and settle.",
  place: "Test room",
  place_detail: "",
  doors_at: null,
  ends_at: new Date(close * 1000).toISOString(),
  banner_url: null,
  banner_focus_y: 0.5,
  poster_color: "gold",
});
console.log(`event ${event.toBase58()}  check-in closes ${new Date(close * 1000).toLocaleTimeString()}`);
}

for (const [i, p] of people.entries()) {
  const ata = await getOrCreateAssociatedTokenAccount(connection, admin, env.usdcMint, p.kp.publicKey);
  await mintTo(connection, admin, env.usdcMint, ata.address, mintAuthority, 10_000_000);
  await sb.from("profiles").upsert({ wallet: p.kp.publicKey.toBase58(), display_name: p.name });
  await getProgram(walletFor(p.kp))
    .methods.register(new (await import("@solana/web3.js")).PublicKey(p.ticket.publicKey))
    .accountsPartial({ attendee: p.kp.publicKey, event, mint: env.usdcMint, attendeeToken: ata.address })
    .rpc();
  console.log(`  ${i}: ${p.name} ${p.kp.publicKey.toBase58()} RSVP'd`);
}

const { regPda } = await import("../src/lib/solana/pdas.ts");
for (const p of existing ? [] : people.slice(0, Number(values.checkin))) {
  await new Promise((r) => setTimeout(r, Math.max(0, (start - 7200 - Date.now() / 1000) * 1000)));
  await getProgram(walletFor(host))
    .methods.checkIn()
    .accountsPartial({ checker: host.publicKey, event, registration: regPda(event, p.kp.publicKey) })
    .rpc();
  console.log(`  checked in ${p.name}`);
}

writeFileSync(
  values.out,
  JSON.stringify({ event: event.toBase58(), host: host.publicKey.toBase58(), people: people.map((p) => ({ name: p.name, wallet: p.kp.publicKey.toBase58(), walletSecret: JSON.stringify(Array.from(p.kp.secretKey)), ticketSecret: bs58.encode(p.ticket.secretKey) })) }, null, 2),
);
console.log(`ticket keys -> ${values.out}`);
