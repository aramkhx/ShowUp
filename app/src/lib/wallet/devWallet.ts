"use client";
// DEV ONLY: a test wallet backed by a keypair in localStorage, so the full flow can be
// exercised in a browser without a wallet extension (and by Playwright). Enabled only
// when NEXT_PUBLIC_DEV_WALLET=1 and never in production builds. Devnet test funds only.
import {
  BaseMessageSignerWalletAdapter,
  WalletConnectionError,
  WalletNotConnectedError,
  WalletReadyState,
  type TransactionOrVersionedTransaction,
  type WalletName,
} from "@solana/wallet-adapter-base";
import { Keypair, VersionedTransaction, type PublicKey, type TransactionVersion } from "@solana/web3.js";
import nacl from "tweetnacl";

export const DEV_WALLET_NAME = "ShowUp Dev Wallet" as WalletName<"ShowUp Dev Wallet">;
const STORAGE_KEY = "showup:devWallet";
/** Test switch: "reject" makes connect fail like a user saying no; "hidden" hides the wallet. */
export const DEV_WALLET_MODE_KEY = "showup:devWallet:mode";

function mode(): string | null {
  try {
    return localStorage.getItem(DEV_WALLET_MODE_KEY);
  } catch {
    return null;
  }
}

export const devWalletEnabled = () =>
  process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DEV_WALLET === "1";

const ICON =
  "data:image/svg+xml;base64," +
  (typeof btoa === "function"
    ? btoa(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><rect width="44" height="44" fill="#17153B"/><text x="22" y="29" font-family="sans-serif" font-size="16" font-weight="700" fill="#FFD60A" text-anchor="middle">DEV</text></svg>',
      )
    : "");

function loadOrCreate(): Keypair {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved) as number[]));
  const kp = Keypair.generate();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(kp.secretKey)));
  return kp;
}

export class DevWalletAdapter extends BaseMessageSignerWalletAdapter<"ShowUp Dev Wallet"> {
  name = DEV_WALLET_NAME;
  url = "https://github.com";
  icon = ICON;
  readyState =
    typeof window === "undefined"
      ? WalletReadyState.Unsupported
      : mode() === "hidden"
        ? WalletReadyState.NotDetected
        : WalletReadyState.Loadable;
  supportedTransactionVersions: ReadonlySet<TransactionVersion> = new Set<TransactionVersion>(["legacy", 0]);
  private keypair: Keypair | null = null;

  get publicKey(): PublicKey | null {
    return this.keypair?.publicKey ?? null;
  }
  get connecting() {
    return false;
  }

  async connect(): Promise<void> {
    if (mode() === "reject") {
      const error = new WalletConnectionError("User rejected the request.");
      this.emit("error", error);
      throw error;
    }
    this.keypair = loadOrCreate();
    this.emit("connect", this.keypair.publicKey);
  }

  async disconnect(): Promise<void> {
    this.keypair = null;
    this.emit("disconnect");
  }

  async signTransaction<T extends TransactionOrVersionedTransaction<this["supportedTransactionVersions"]>>(tx: T): Promise<T> {
    if (!this.keypair) throw new WalletNotConnectedError();
    if (tx instanceof VersionedTransaction) tx.sign([this.keypair]);
    else tx.partialSign(this.keypair);
    return tx;
  }

  async signMessage(message: Uint8Array): Promise<Uint8Array> {
    if (!this.keypair) throw new WalletNotConnectedError();
    return nacl.sign.detached(message, this.keypair.secretKey);
  }
}
