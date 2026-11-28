import { getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { Connection, Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import type { NextRequest } from "next/server";
import { handleFaucet } from "@/lib/api/faucet";
import { env } from "@/lib/env";
import { getSupabaseAdmin, notConfigured } from "@/lib/supabase/server";

/** POST { wallet }: mints 10 test USDC on devnet. The mint authority never leaves the server. */
export async function POST(req: NextRequest) {
  if (env.cluster !== "devnet") return Response.json({ error: "Not available" }, { status: 404 });
  const sb = getSupabaseAdmin();
  if (!sb) return notConfigured();
  const secret = process.env.FAUCET_MINT_AUTHORITY;
  if (!secret) return Response.json({ error: "The faucet isn't set up (FAUCET_MINT_AUTHORITY)." }, { status: 503 });
  const authority = Keypair.fromSecretKey(bs58.decode(secret));
  const connection = new Connection(env.rpcUrl, "confirmed");

  const raw = await req.json().catch(() => null);
  try {
    const result = await handleFaucet(raw, {
      cluster: env.cluster,
      now: () => Math.floor(Date.now() / 1000),
      lastClaim: async (wallet) => {
        const { data } = await sb.from("faucet_claims").select("last_claim_at").eq("wallet", wallet).maybeSingle();
        return data ? Math.floor(new Date(data.last_claim_at as string).getTime() / 1000) : null;
      },
      recordClaim: async (wallet, at) => {
        const { error } = await sb.from("faucet_claims").upsert({ wallet, last_claim_at: new Date(at * 1000).toISOString() });
        if (error) throw new Error(error.message);
      },
      mint: async (wallet, amount) => {
        // The mint authority also pays the fee and the account rent (devnet SOL).
        const ata = await getOrCreateAssociatedTokenAccount(connection, authority, env.usdcMint, wallet);
        return mintTo(connection, authority, env.usdcMint, ata.address, authority, amount);
      },
    });
    return Response.json(result.body, { status: result.status });
  } catch (e) {
    console.error("faucet failed", e);
    return Response.json({ error: "The faucet couldn't send test USDC right now. Try again in a minute." }, { status: 502 });
  }
}
