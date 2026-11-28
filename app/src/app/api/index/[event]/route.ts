import { Connection, PublicKey } from "@solana/web3.js";
import type { NextRequest } from "next/server";
import { handleIndex, type TxLogs } from "@/lib/api/indexer";
import { env } from "@/lib/env";
import { getSupabaseAdmin, notConfigured } from "@/lib/supabase/server";

const MAX_SIGNATURES = 2_000; // an event with 600+ people would need more; plenty for now
const PARALLEL = 2; // gentle on public RPCs, which also refuse JSON-RPC batches

/** Public RPCs rate-limit per method; back off and retry instead of failing the index. */
async function withRetry<T>(fn: () => Promise<T>, tries = 6): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= tries - 1 || !/429|Too Many Requests/i.test(String((e as Error)?.message ?? e))) throw e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** i));
    }
  }
}

async function fetchTxs(connection: Connection, event: string): Promise<TxLogs[]> {
  const address = new PublicKey(event);
  const sigs: { signature: string; err: unknown }[] = [];
  let before: string | undefined;
  while (sigs.length < MAX_SIGNATURES) {
    const page = await withRetry(() => connection.getSignaturesForAddress(address, { before, limit: 1000 }, "confirmed"));
    sigs.push(...page);
    if (page.length < 1000) break;
    before = page[page.length - 1].signature;
  }
  const ok = sigs.filter((s) => !s.err).map((s) => s.signature);
  const out: TxLogs[] = [];
  for (let i = 0; i < ok.length; i += PARALLEL) {
    const chunk = ok.slice(i, i + PARALLEL);
    const txs = await Promise.all(chunk.map((sig) => withRetry(() => connection.getTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }))));
    txs.forEach((tx, j) => {
      if (tx?.meta?.logMessages) out.push({ signature: chunk[j], blockTime: tx.blockTime ?? null, logs: tx.meta.logMessages });
    });
  }
  return out;
}

/** POST: re-index one event's results from chain data. Public and idempotent. */
export async function POST(_req: NextRequest, ctx: RouteContext<"/api/index/[event]">) {
  const { event } = await ctx.params;
  const sb = getSupabaseAdmin();
  if (!sb) return notConfigured();
  // web3.js's own 429 retry logs noisily and gives up early; withRetry handles it.
  const connection = new Connection(env.rpcUrl, { commitment: "confirmed", disableRetryOnRateLimit: true });
  try {
    const result = await handleIndex(event, {
      fetchTxs: (e) => fetchTxs(connection, e),
      hostOf: async (e) => {
        const { data } = await sb.from("events").select("host").eq("event_pda", e).maybeSingle();
        return (data?.host as string | undefined) ?? null;
      },
      upsertResults: async (rows) => {
        const { error } = await sb.from("results").upsert(rows);
        if (error) throw new Error(error.message);
      },
      upsertSummary: async (row) => {
        const { error } = await sb.from("event_summaries").upsert(row);
        if (error) throw new Error(error.message);
      },
    });
    return Response.json(result.body, { status: result.status });
  } catch (e) {
    console.error("index failed", e);
    const detail = process.env.NODE_ENV === "production" ? undefined : String((e as Error)?.message ?? e).slice(0, 300);
    return Response.json({ error: "Couldn't read the event's history right now. Try again in a minute.", detail }, { status: 502 });
  }
}
