// Makes one demo wallet "Trusted" by running short reputation-eligible events
// (verified demo host, 2 USDC base deposit) where it shows up every time.
// Resumable: it first settles any earlier demo events that are past check-in close,
// then runs only as many new events as the wallet still needs.
// Sends one transaction at a time so the public devnet RPC doesn't rate-limit it.
//   pnpm run seed-trusted [path/to/wallet.json]   (default: keys/demo-trusted.json, created if missing)
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { LAMPORTS_PER_SOL, PublicKey, SystemProgram, type Keypair } from "@solana/web3.js";
import { getAccount, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import {
  BN,
  ROOT,
  USDC,
  admin,
  chainNow,
  connection,
  eventPda,
  explorer,
  hostPda,
  loadOrCreateKeypair,
  mintAuthority,
  profilePda,
  programFor,
  readDeployment,
  regPda,
  send,
  sleep,
  vaultPda,
  writeDeployment,
} from "./lib.js";
import { setVerified } from "./verify-host.js";

const TARGET_ATTENDED = 5;
const BASE_DEPOSIT = 2 * USDC; // equals the min reputation deposit, so events count
const PAUSE_MS = 400; // between transactions, to stay under public RPC limits

const d = readDeployment();
const mint = new PublicKey(d.usdcMint);
const treasury = new PublicKey(d.treasury);
const adminProgram = programFor(admin);

/** Runs `fn` with a pause after it, retrying a few times on rate limits. */
async function step<T>(label: string, fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const out = await fn();
      await sleep(PAUSE_MS);
      return out;
    } catch (e) {
      const msg = String(e);
      if (attempt < 5 && /429|Too Many Requests|blockhash|timed out/i.test(msg)) {
        console.log(`  ${label}: busy RPC, retrying (${attempt})`);
        await sleep(2000 * attempt);
        continue;
      }
      throw e;
    }
  }
}

async function topUpSol(to: PublicKey, sol: number) {
  const have = await connection.getBalance(to);
  const want = Math.round(sol * LAMPORTS_PER_SOL);
  if (have >= want) return;
  await step("fund", () =>
    send([SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: to, lamports: want - have })], [admin]),
  );
}

function tierName(attended: number, noShows: number): string {
  const total = attended + noShows;
  if (attended >= 5 && attended * 100 >= 95 * total) return "Trusted";
  if (attended >= 3 && attended * 100 >= 80 * total) return "Reliable";
  if (total >= 2 && attended * 100 < 50 * total) return "Flaky";
  return "New";
}

/** Finalizes, resolves every RSVP and closes one event that is past check-in close. */
async function settle(event: PublicKey) {
  const ev = await adminProgram.account.event.fetch(event);
  if ("open" in ev.status) {
    await step("finalize", () =>
      adminProgram.methods.finalize().accountsPartial({ event, treasury, mint, vault: vaultPda(event) }).rpc(),
    );
  }
  const after = await adminProgram.account.event.fetch(event);
  // Registration layout: 8-byte discriminator, attendee (32), event (32).
  const regs = await adminProgram.account.registration.all([
    { memcmp: { offset: 40, bytes: event.toBase58() } },
  ]);
  for (const { account: r } of regs) {
    const noShow = "finalized" in after.status && after.attendedCount > 0 && "registered" in r.status;
    if (noShow) {
      await step("mark no-show", () =>
        adminProgram.methods
          .markNoShow()
          .accountsPartial({
            caller: admin.publicKey,
            event,
            registration: regPda(event, r.attendee),
            profile: profilePda(r.attendee),
          })
          .rpc(),
      );
    } else {
      const ata = await getOrCreateAssociatedTokenAccount(connection, admin, mint, r.attendee);
      await step("claim", () =>
        adminProgram.methods
          .claim()
          .accountsPartial({
            caller: admin.publicKey,
            attendee: r.attendee,
            event,
            mint,
            vault: vaultPda(event),
            attendeeToken: ata.address,
            registration: regPda(event, r.attendee),
            profile: profilePda(r.attendee),
          })
          .rpc(),
      );
    }
  }
  const sig = await step("close", () =>
    adminProgram.methods
      .closeEvent()
      .accountsPartial({ host: after.host, event, treasury, mint, vault: vaultPda(event) })
      .rpc(),
  );
  console.log(`  settled ${event.toBase58()}  ${explorer("tx", sig)}`);
}

async function settleFinished(host: PublicKey) {
  // Event layout: 8-byte discriminator, then host (32).
  const events = await adminProgram.account.event.all([{ memcmp: { offset: 8, bytes: host.toBase58() } }]);
  const now = await chainNow();
  const done = events.filter((e) => now > e.account.checkinCloseTs.toNumber() || "cancelled" in e.account.status);
  if (done.length) console.log(`Settling ${done.length} earlier demo event(s)...`);
  for (const e of done) await settle(e.publicKey);
  return events.length - done.length; // still running
}

async function main() {
  const host = loadOrCreateKeypair(resolve(ROOT, "keys/demo-host.json"));
  const demo: Keypair = loadOrCreateKeypair(process.argv[2] ?? resolve(ROOT, "keys/demo-trusted.json"));
  console.log(`Demo host    ${host.publicKey.toBase58()}`);
  console.log(`Demo wallet  ${demo.publicKey.toBase58()}`);

  await topUpSol(host.publicKey, 0.05);
  await topUpSol(demo.publicKey, 0.05);

  const hostProgram = programFor(host);
  const hp = await hostProgram.account.hostProfile.fetchNullable(hostPda(host.publicKey));
  if (!hp?.verified) {
    await step("verify host", () => setVerified(host.publicKey, true));
    console.log("Verified the demo host");
  }

  const running = await settleFinished(host.publicKey);
  if (running > 0) {
    throw new Error(`${running} demo event(s) are still running. Re-run in a couple of minutes.`);
  }

  const before = await adminProgram.account.userProfile.fetchNullable(profilePda(demo.publicKey));
  const needed = Math.max(0, TARGET_ATTENDED - (before?.attended ?? 0));
  if (before && before.noShows > 0) {
    console.log(`Note: the wallet has ${before.noShows} no-show(s); Trusted needs a 95% show rate.`);
  }

  if (needed > 0) {
    const demoAta = await getOrCreateAssociatedTokenAccount(connection, admin, mint, demo.publicKey);
    const need = BigInt(needed * BASE_DEPOSIT);
    const have = (await getAccount(connection, demoAta.address)).amount;
    if (have < need) {
      await step("mint", () => mintTo(connection, admin, mint, demoAta.address, mintAuthority(), need - have));
    }

    // RSVPs close at start; allow ~8 s per event for sequential sends.
    const now = await chainNow();
    const startTs = now + 45 + needed * 8;
    const closeTs = startTs + 20;
    const ids = Array.from({ length: needed }, () => new BN(randomBytes(8), "le"));
    const events = ids.map((id) => eventPda(host.publicKey, id));
    const demoProgram = programFor(demo);

    console.log(`Running ${needed} event(s)...`);
    for (const [i, id] of ids.entries()) {
      const event = events[i];
      await step("create", () =>
        hostProgram.methods
          .createEvent(id, {
            baseDeposit: new BN(BASE_DEPOSIT),
            capacity: 10,
            startTs: new BN(startTs),
            cancelDeadline: new BN(startTs),
            checkinCloseTs: new BN(closeTs),
            scannerKey: host.publicKey,
          })
          .accountsPartial({ host: host.publicKey, mint })
          .rpc(),
      );
      await step("register", () =>
        demoProgram.methods
          .register(demo.publicKey) // ticket key unused in this script
          .accountsPartial({ attendee: demo.publicKey, event, mint, attendeeToken: demoAta.address })
          .rpc(),
      );
      await step("check in", () =>
        hostProgram.methods
          .checkIn()
          .accountsPartial({ checker: host.publicKey, event, registration: regPda(event, demo.publicKey) })
          .rpc(),
      );
      console.log(`  ${i + 1}/${needed} RSVP'd and checked in`);
    }

    for (;;) {
      const t = await chainNow();
      if (t > closeTs) break;
      process.stdout.write(`\rWaiting for check-in to close: ${closeTs - t + 1}s   `);
      await sleep(5000);
    }
    console.log("\nSettling...");
    for (const event of events) await settle(event);
  }

  const profile = await adminProgram.account.userProfile.fetch(profilePda(demo.publicKey));
  const tier = tierName(profile.attended, profile.noShows);
  console.log(`\nDemo wallet record: ${profile.attended} attended, ${profile.noShows} no-shows -> ${tier}`);
  writeDeployment({ ...d, demoHost: host.publicKey.toBase58(), demoTrusted: demo.publicKey.toBase58() });
  if (tier !== "Trusted") process.exit(1);
  console.log("Import keys/demo-trusted.json into a wallet to demo the Trusted band.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
