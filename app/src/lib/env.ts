// Public configuration. Each NEXT_PUBLIC_* is read literally so Next can inline it.
// Defaults point at the devnet deployment in program/deployments/devnet.json.
import { PublicKey } from "@solana/web3.js";
import idl from "@showup/shared/idl/showup.json";

export type Cluster = "devnet" | "localnet" | "mainnet-beta";

export const env = {
  cluster: (process.env.NEXT_PUBLIC_CLUSTER ?? "devnet") as Cluster,
  rpcUrl: process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com",
  programId: new PublicKey(process.env.NEXT_PUBLIC_PROGRAM_ID || idl.address),
  usdcMint: new PublicKey(
    process.env.NEXT_PUBLIC_USDC_MINT || "92y3yFPF7KpAvE1A2Wj6eHrbiTuoLifBgDxCYwVXXvGJ",
  ),
  /** Part of every signed message (ticket keys, signed writes). */
  appDomain: process.env.NEXT_PUBLIC_APP_DOMAIN || "localhost:3000",
  /** Nostr relay for Seeker Connect. Unset = Seeker Connect stays off. */
  seekerRelayDomain: process.env.NEXT_PUBLIC_SEEKER_RELAY_DOMAIN || "",
};

/** Solana Wallet Standard chain id for the configured cluster. */
export const walletChain = env.cluster === "mainnet-beta" ? "solana:mainnet" : "solana:devnet";

export function explorerUrl(kind: "address" | "tx", id: string): string {
  const q =
    env.cluster === "mainnet-beta"
      ? ""
      : env.cluster === "localnet"
        ? `?cluster=custom&customUrl=${encodeURIComponent(env.rpcUrl)}`
        : "?cluster=devnet";
  return `https://explorer.solana.com/${kind}/${id}${q}`;
}
