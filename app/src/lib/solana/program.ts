// Typed Anchor client built from the synced IDL (app/src/idl, see program/scripts/sync-idl.sh).
import { AnchorProvider, Program, type Idl } from "@anchor-lang/core";
import { Connection, Keypair, type PublicKey, type Transaction, type VersionedTransaction } from "@solana/web3.js";
import idl from "@showup/shared/idl/showup.json";
import type { Showup } from "@showup/shared/idl/showup";
import { env } from "@/lib/env";

export type ShowupProgram = Program<Showup>;

/** What Anchor needs from a wallet; wallet-adapter's useAnchorWallet() returns this shape. */
export type AnchorWalletLike = {
  publicKey: PublicKey;
  signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>;
  signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>;
};

let sharedConnection: Connection | null = null;

export function getConnection(): Connection {
  sharedConnection ??= new Connection(env.rpcUrl, { commitment: "confirmed" });
  return sharedConnection;
}

function withAddress(): Showup {
  // The program id can be overridden by env (e.g. a localnet deploy).
  return { ...(idl as object), address: env.programId.toBase58() } as unknown as Showup;
}

export function getProgram(wallet: AnchorWalletLike, connection = getConnection()): ShowupProgram {
  const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed" });
  return new Program(withAddress() as unknown as Idl, provider) as unknown as ShowupProgram;
}

/** For reads and instruction building only; signing throws. */
export function getReadonlyProgram(connection = getConnection()): ShowupProgram {
  const nobody = Keypair.generate().publicKey;
  const wallet: AnchorWalletLike = {
    publicKey: nobody,
    signTransaction: () => Promise.reject(new Error("read-only program cannot sign")),
    signAllTransactions: () => Promise.reject(new Error("read-only program cannot sign")),
  };
  return getProgram(wallet, connection);
}
