// Makes one demo wallet "Trusted" by running 5 short reputation-eligible events
// (verified demo host, 2 USDC base deposit) where it shows up every time.
// Takes about two minutes, since the program only finalizes after check-in closes.
//   pnpm seed-trusted [path/to/wallet.json]     (default: keys/demo-trusted.json, created if missing)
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

const EVENTS = 5;
const BASE_DEPOSIT = 2 * USDC; // equals the min reputation deposit, so events count

async function topUpSol(to: PublicKey, sol: number) {
  const have = await connection.getBalance(to);
  const want = Math.round(sol * LAMPORTS_PER_SOL);
  if (have >= want) return;
  await send([SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: to, lamports: want - have })], [admin]);
}

function tierName(attended: number, noShows: number): string {
  const total = attended + noShows;
  if (attended >= 5 && attended * 100 >= 95 * total) return "Trusted";
  if (attended >= 3 && attended * 100 >= 80 * total) return "Reliable";
  if (total >= 2 && attended * 100 < 50 * total) return "Flaky";
  return "New";
}

async function main() {
  const d = readDeployment();
  const mint = new PublicKey(d.usdcMint);
  const host = loadOrCreateKeypair(resolve(ROOT, "keys/demo-host.json"));
  const demo: Keypair = loadOrCreateKeypair(process.argv[2] ?? resolve(ROOT, "keys/demo-trusted.json"));
  console.log(`Demo host    ${host.publicKey.toBase58()}`);
  console.log(`Demo wallet  ${demo.publicKey.toBase58()}`);

  // SOL for rent and fees (returned when RSVPs and events close).
  await topUpSol(host.publicKey, 0.05);
  await topUpSol(demo.publicKey, 0.05);

  // Verified host, so these events change reputation.
  const hostProgram = programFor(host);
  const hp = await hostProgram.account.hostProfile.fetchNullable(hostPda(host.publicKey));
  if (!hp?.verified) {
    await setVerified(host.publicKey, true);
    console.log("Verified the demo host");
  }

  // Enough test USDC for 5 deposits at the New price (100%).
  const demoAta = await getOrCreateAssociatedTokenAccount(connection, admin, mint, demo.publicKey);
  const need = BigInt(EVENTS * BASE_DEPOSIT);
  const have = (await getAccount(connection, demoAta.address)).amount;
  if (have < need) {
    await mintTo(connection, admin, mint, demoAta.address, mintAuthority(), need - have);
  }

  // Short schedule on chain time: RSVPs close at start (+60 s), check-in closes at +90 s.
  const now = await chainNow();
  const startTs = now + 60;
  const ids = Array.from({ length: EVENTS }, () => new BN(randomBytes(8), "le"));
  const events = ids.map((id) => eventPda(host.publicKey, id));

  console.log(`Creating ${EVENTS} events...`);
  await Promise.all(
    ids.map((id) =>
      hostProgram.methods
        .createEvent(id, {
          baseDeposit: new BN(BASE_DEPOSIT),
          capacity: 10,
          startTs: new BN(startTs),
          cancelDeadline: new BN(startTs),
          checkinCloseTs: new BN(startTs + 30),
          scannerKey: host.publicKey,
        })
        .accountsPartial({ host: host.publicKey, mint })
        .rpc(),
    ),
  );
  for (const e of events) {
    const ev = await hostProgram.account.event.fetch(e);
    if (!ev.reputationEligible) throw new Error(`Event ${e.toBase58()} is not reputation-eligible`);
  }

  console.log("RSVPing and checking in...");
  const demoProgram = programFor(demo);
  await Promise.all(
    events.map((event) =>
      demoProgram.methods
        .register(demo.publicKey) // ticket key unused in this script
        .accountsPartial({ attendee: demo.publicKey, event, mint, attendeeToken: demoAta.address })
        .rpc(),
    ),
  );
  await Promise.all(
    events.map((event) =>
      hostProgram.methods
        .checkIn()
        .accountsPartial({ checker: host.publicKey, event, registration: regPda(event, demo.publicKey) })
        .rpc(),
    ),
  );

  // Wait for chain time to pass check-in close.
  const close = startTs + 30;
  for (;;) {
    const t = await chainNow();
    if (t > close) break;
    process.stdout.write(`\rWaiting for check-in to close: ${close - t + 1}s   `);
    await sleep(5000);
  }
  console.log("\nSettling...");

  const adminProgram = programFor(admin);
  const treasury = new PublicKey(d.treasury);
  for (const event of events) {
    await adminProgram.methods.finalize().accountsPartial({ event, treasury, mint, vault: vaultPda(event) }).rpc();
    await adminProgram.methods
      .claim()
      .accountsPartial({
        caller: admin.publicKey,
        attendee: demo.publicKey,
        event,
        mint,
        vault: vaultPda(event),
        attendeeToken: demoAta.address,
        registration: regPda(event, demo.publicKey),
        profile: profilePda(demo.publicKey),
      })
      .rpc();
    const sig = await adminProgram.methods
      .closeEvent()
      .accountsPartial({ host: host.publicKey, event, treasury, mint, vault: vaultPda(event) })
      .rpc();
    console.log(`  settled ${event.toBase58()}  ${explorer("tx", sig)}`);
  }

  const profile = await adminProgram.account.userProfile.fetch(profilePda(demo.publicKey));
  const tier = tierName(profile.attended, profile.noShows);
  console.log(`\nDemo wallet record: ${profile.attended} attended, ${profile.noShows} no-shows -> ${tier}`);
  writeDeployment({ ...d, demoHost: host.publicKey.toBase58(), demoTrusted: demo.publicKey.toBase58() });
  if (tier !== "Trusted") process.exit(1);
  console.log(`Import keys/demo-trusted.json into a wallet to demo the Trusted band.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
