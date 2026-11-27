// Shared helpers for the ShowUp admin scripts (devnet or a local validator).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";
import bs58 from "bs58";
import BN from "bn.js";
import { AnchorProvider, Program, type Idl } from "@anchor-lang/core";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  VersionedTransaction,
  sendAndConfirmTransaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import type { Showup } from "../target/types/showup.js";

export { BN };

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
loadDotenv({ path: resolve(ROOT, ".env") });

export const USDC_DECIMALS = 6;
export const USDC = 1_000_000;

/** "devnet" (default) or "localnet". Picks the RPC and the deployments file. */
export const CLUSTER = (process.env.CLUSTER ?? "devnet") as "devnet" | "localnet";
export const RPC_URL =
  process.env.RPC_URL ??
  (CLUSTER === "localnet" ? "http://127.0.0.1:8899" : "https://api.devnet.solana.com");

export const connection = new Connection(RPC_URL, "confirmed");

export function loadKeypair(path: string): Keypair {
  const p = path.startsWith("~") ? path.replace("~", homedir()) : path;
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, "utf8"))));
}

/** Loads a keypair file, creating it (mode 600) if it doesn't exist yet. */
export function loadOrCreateKeypair(path: string): Keypair {
  if (existsSync(path)) return loadKeypair(path);
  const kp = Keypair.generate();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  return kp;
}

/** The deployer = program upgrade authority = config admin. */
export const admin = loadKeypair(process.env.ADMIN_KEYPAIR ?? "~/.config/solana/id.json");

/** Mint authority for the test USDC mint, from FAUCET_MINT_AUTHORITY (base58 secret key). */
export function mintAuthority(): Keypair {
  const secret = process.env.FAUCET_MINT_AUTHORITY;
  if (!secret) {
    throw new Error(
      "FAUCET_MINT_AUTHORITY is not set. Run `pnpm run init-config` once: it creates one and writes program/.env.",
    );
  }
  return Keypair.fromSecretKey(bs58.decode(secret));
}

function walletFor(kp: Keypair) {
  return {
    publicKey: kp.publicKey,
    payer: kp,
    async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
      if (tx instanceof VersionedTransaction) tx.sign([kp]);
      else tx.partialSign(kp);
      return tx;
    },
    async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
      for (const tx of txs) await this.signTransaction(tx);
      return txs;
    },
  };
}

const idl = JSON.parse(readFileSync(resolve(ROOT, "target/idl/showup.json"), "utf8")) as Idl;

/** Typed program client acting as `signer`. */
export function programFor(signer: Keypair): Program<Showup> {
  const provider = new AnchorProvider(connection, walletFor(signer), { commitment: "confirmed" });
  return new Program(idl as unknown as Showup, provider);
}

export const PROGRAM_ID = new PublicKey((idl as { address: string }).address);

// ---------- PDAs (same seeds as program/constants.rs) ----------

const pda = (...seeds: (Buffer | Uint8Array)[]) =>
  PublicKey.findProgramAddressSync(seeds, PROGRAM_ID)[0];
const u64le = (n: BN) => n.toArrayLike(Buffer, "le", 8);

export const configPda = () => pda(Buffer.from("config"));
export const hostPda = (host: PublicKey) => pda(Buffer.from("host"), host.toBuffer());
export const eventPda = (host: PublicKey, id: BN) => pda(Buffer.from("event"), host.toBuffer(), u64le(id));
export const vaultPda = (event: PublicKey) => pda(Buffer.from("vault"), event.toBuffer());
export const regPda = (event: PublicKey, attendee: PublicKey) =>
  pda(Buffer.from("reg"), event.toBuffer(), attendee.toBuffer());
export const profilePda = (user: PublicKey) => pda(Buffer.from("profile"), user.toBuffer());

// ---------- Deployments file (public addresses only) ----------

export type Deployment = {
  cluster: string;
  programId: string;
  admin: string;
  usdcMint: string;
  treasury: string;
  config: string;
  demoHost?: string;
  demoTrusted?: string;
};

export const deploymentPath = resolve(ROOT, `deployments/${CLUSTER}.json`);

export function readDeployment(): Deployment {
  if (!existsSync(deploymentPath)) {
    throw new Error(`${deploymentPath} not found. Run \`pnpm run init-config\` first.`);
  }
  return JSON.parse(readFileSync(deploymentPath, "utf8"));
}

export function writeDeployment(d: Deployment) {
  mkdirSync(dirname(deploymentPath), { recursive: true });
  writeFileSync(deploymentPath, JSON.stringify(d, null, 2) + "\n");
}

// ---------- Misc ----------

export async function send(ixs: TransactionInstruction[], signers: Keypair[]): Promise<string> {
  return sendAndConfirmTransaction(connection, new Transaction().add(...ixs), signers, {
    commitment: "confirmed",
  });
}

/** Chain time (the Clock sysvar the program sees), which can drift from wall time. */
export async function chainNow(): Promise<number> {
  const slot = await connection.getSlot("confirmed");
  const t = await connection.getBlockTime(slot);
  return t ?? Math.floor(Date.now() / 1000);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function explorer(kind: "address" | "tx", id: string): string {
  const q = CLUSTER === "localnet" ? `?cluster=custom&customUrl=${encodeURIComponent(RPC_URL)}` : "?cluster=devnet";
  return `https://explorer.solana.com/${kind}/${id}${q}`;
}

export const fmtUsdc = (base: number | bigint | BN) => (Number(base.toString()) / USDC).toFixed(2);
