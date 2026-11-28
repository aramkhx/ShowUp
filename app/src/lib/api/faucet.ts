// Devnet faucet rules: devnet only, 10 test USDC, once per wallet per hour.
import { PublicKey } from "@solana/web3.js";
import type { HttpResult } from "@/lib/api/writes";

export const FAUCET_AMOUNT = 10_000_000n; // 10 USDC
export const FAUCET_COOLDOWN_SECONDS = 3600;

export type FaucetDeps = {
  cluster: string;
  now: () => number; // unix seconds
  lastClaim: (wallet: string) => Promise<number | null>;
  recordClaim: (wallet: string, at: number) => Promise<void>;
  /** Mints `amount` to the wallet's USDC account (creating it); returns the signature. */
  mint: (wallet: PublicKey, amount: bigint) => Promise<string>;
};

export async function handleFaucet(raw: unknown, deps: FaucetDeps): Promise<HttpResult> {
  if (deps.cluster !== "devnet") return { status: 404, body: { error: "The test USDC faucet only runs on devnet" } };

  const walletText = (raw as { wallet?: unknown } | null)?.wallet;
  let wallet: PublicKey;
  try {
    if (typeof walletText !== "string") throw new Error();
    wallet = new PublicKey(walletText);
  } catch {
    return { status: 400, body: { error: "That isn't a Solana wallet address" } };
  }

  const now = deps.now();
  const last = await deps.lastClaim(wallet.toBase58());
  if (last !== null && now - last < FAUCET_COOLDOWN_SECONDS) {
    const minutes = Math.ceil((FAUCET_COOLDOWN_SECONDS - (now - last)) / 60);
    return {
      status: 429,
      body: { error: `You got test USDC less than an hour ago. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` },
    };
  }

  const signature = await deps.mint(wallet, FAUCET_AMOUNT);
  await deps.recordClaim(wallet.toBase58(), now);
  return { status: 200, body: { ok: true, amount: FAUCET_AMOUNT.toString(), signature } };
}
