// One-time setup after deploy: test USDC mint, admin treasury, and the Config account.
// Safe to re-run: everything that already exists is reused.
//   CLUSTER=devnet pnpm run init-config      (default)
//   CLUSTER=localnet pnpm run init-config
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import bs58 from "bs58";
import { Keypair, PublicKey } from "@solana/web3.js";
import { createMint, getMint, getOrCreateAssociatedTokenAccount } from "@solana/spl-token";
import {
  BN,
  CLUSTER,
  PROGRAM_ID,
  ROOT,
  USDC,
  USDC_DECIMALS,
  admin,
  configPda,
  connection,
  deploymentPath,
  explorer,
  fmtUsdc,
  programFor,
  writeDeployment,
  type Deployment,
} from "./lib.js";

const FEE_BPS = 1000; // 10%
const MIN_REPUTATION_DEPOSIT = 2 * USDC;
const BPF_LOADER_UPGRADEABLE = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");

function ensureMintAuthority(): Keypair {
  const existing = process.env.FAUCET_MINT_AUTHORITY;
  if (existing) return Keypair.fromSecretKey(bs58.decode(existing));
  const kp = Keypair.generate();
  const envPath = resolve(ROOT, ".env");
  appendFileSync(
    envPath,
    `\n# Test USDC mint authority (server-only secret, never commit)\nFAUCET_MINT_AUTHORITY=${bs58.encode(kp.secretKey)}\n`,
    { mode: 0o600 },
  );
  process.env.FAUCET_MINT_AUTHORITY = bs58.encode(kp.secretKey);
  console.log(`Created a mint authority and saved it to ${envPath} (gitignored).`);
  return kp;
}

async function main() {
  console.log(`Cluster: ${CLUSTER}  Admin: ${admin.publicKey.toBase58()}`);

  const programInfo = await connection.getAccountInfo(PROGRAM_ID);
  if (!programInfo?.executable) {
    throw new Error(`Program ${PROGRAM_ID.toBase58()} is not deployed on ${CLUSTER}. Run \`pnpm run deploy-program\` first.`);
  }

  const mintAuthority = ensureMintAuthority();
  const previous: Partial<Deployment> = existsSync(deploymentPath)
    ? JSON.parse(readFileSync(deploymentPath, "utf8"))
    : {};

  // 1. Test USDC mint (6 decimals), minted only by the faucet authority.
  let mint: PublicKey | undefined;
  if (previous.usdcMint) {
    try {
      const m = await getMint(connection, new PublicKey(previous.usdcMint));
      if (m.mintAuthority?.equals(mintAuthority.publicKey)) mint = m.address;
    } catch {
      /* gone (e.g. local validator reset): create a new one */
    }
  }
  if (!mint) {
    mint = await createMint(connection, admin, mintAuthority.publicKey, null, USDC_DECIMALS);
    console.log(`Created test USDC mint ${mint.toBase58()}`);
  } else {
    console.log(`Reusing test USDC mint ${mint.toBase58()}`);
  }

  // 2. Treasury: the admin's USDC account. Receives the no-show fee and rounding dust.
  const treasury = await getOrCreateAssociatedTokenAccount(connection, admin, mint, admin.publicKey);
  console.log(`Treasury ${treasury.address.toBase58()}`);

  // 3. Config (once, signed by the upgrade authority).
  const program = programFor(admin);
  const config = configPda();
  const existing = await program.account.config.fetchNullable(config);
  if (existing) {
    console.log(
      `Config already initialized: fee ${existing.feeBps / 100}%, min reputation deposit ${fmtUsdc(existing.minReputationDeposit)} USDC`,
    );
    if (!existing.treasuryMint.equals(mint)) {
      throw new Error(
        `Config uses mint ${existing.treasuryMint.toBase58()}, not ${mint.toBase58()}. ` +
          "Restore the old mint authority in program/.env, or redeploy to a fresh program id.",
      );
    }
  } else {
    const [programData] = PublicKey.findProgramAddressSync([PROGRAM_ID.toBuffer()], BPF_LOADER_UPGRADEABLE);
    const sig = await program.methods
      .initializeConfig(FEE_BPS, new BN(MIN_REPUTATION_DEPOSIT))
      .accountsPartial({
        admin: admin.publicKey,
        config,
        treasury: treasury.address,
        treasuryMint: mint,
        program: PROGRAM_ID,
        programData,
      })
      .rpc();
    console.log(`Initialized config: fee 10%, min reputation deposit 2.00 USDC  ${explorer("tx", sig)}`);
  }

  writeDeployment({
    ...previous,
    cluster: CLUSTER,
    programId: PROGRAM_ID.toBase58(),
    admin: admin.publicKey.toBase58(),
    usdcMint: mint.toBase58(),
    treasury: treasury.address.toBase58(),
    config: config.toBase58(),
  });
  console.log(`\nWrote ${deploymentPath}`);
  console.log("\nFor app/.env.local:");
  console.log(`NEXT_PUBLIC_CLUSTER=${CLUSTER}`);
  console.log(`NEXT_PUBLIC_PROGRAM_ID=${PROGRAM_ID.toBase58()}`);
  console.log(`NEXT_PUBLIC_USDC_MINT=${mint.toBase58()}`);
  console.log("FAUCET_MINT_AUTHORITY=<copy from program/.env>");
  console.log(`\nProgram: ${explorer("address", PROGRAM_ID.toBase58())}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
