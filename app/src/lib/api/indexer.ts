// Result indexer (approved decision 5): rebuilds `results` and `event_summaries` from the
// program's emitted events in the event PDA's transactions. Only chain data goes in, so the
// index can't be forged, and re-running it upserts the same rows (idempotent).
import { BorshCoder, EventParser, type Idl } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import idl from "@showup/shared/idl/showup.json";

export type TxLogs = { signature: string; blockTime: number | null; logs: string[] };

export type ResultRow = {
  event_pda: string;
  attendee: string;
  outcome: "attended" | "no_show" | "refund";
  deposit: string;
  payout: string;
  tx_sig: string;
  block_time: string | null;
};

export type SummaryRow = {
  event_pda: string;
  fee: string;
  distributable: string;
  attended_count: number;
  registered_count: number;
  finalized_at: string | null;
};

type Num = { toString(): string };
type Decoded =
  | { name: "Claimed"; data: { event: PublicKey; attendee: PublicKey; deposit: Num; payout: Num; refund: boolean } }
  | { name: "NoShowMarked"; data: { event: PublicKey; attendee: PublicKey; deposit: Num; reputation: boolean } }
  | { name: "EventFinalized"; data: { event: PublicKey; fee: Num; distributable: Num; attended_count: number; registered_count: number } };

const iso = (t: number | null) => (t === null ? null : new Date(t * 1000).toISOString());

let parser: EventParser | null = null;
function getParser(): EventParser {
  const programId = new PublicKey((idl as { address: string }).address);
  parser ??= new EventParser(programId, new BorshCoder(idl as Idl));
  return parser;
}

/** Pure: the rows a set of transactions produces for one event. Later transactions win. */
export function parseResults(eventPda: string, txs: TxLogs[]): { results: ResultRow[]; summary: SummaryRow | null } {
  const byAttendee = new Map<string, ResultRow>();
  let summary: SummaryRow | null = null;
  const ordered = [...txs].sort((a, b) => (a.blockTime ?? 0) - (b.blockTime ?? 0));
  for (const tx of ordered) {
    for (const ev of getParser().parseLogs(tx.logs) as Iterable<Decoded>) {
      if (ev.data.event.toBase58() !== eventPda) continue;
      if (ev.name === "Claimed") {
        const attendee = ev.data.attendee.toBase58();
        byAttendee.set(attendee, {
          event_pda: eventPda,
          attendee,
          outcome: ev.data.refund ? "refund" : "attended",
          deposit: ev.data.deposit.toString(),
          payout: ev.data.payout.toString(),
          tx_sig: tx.signature,
          block_time: iso(tx.blockTime),
        });
      } else if (ev.name === "NoShowMarked") {
        const attendee = ev.data.attendee.toBase58();
        byAttendee.set(attendee, {
          event_pda: eventPda,
          attendee,
          outcome: "no_show",
          deposit: ev.data.deposit.toString(),
          payout: "0",
          tx_sig: tx.signature,
          block_time: iso(tx.blockTime),
        });
      } else if (ev.name === "EventFinalized") {
        summary = {
          event_pda: eventPda,
          fee: ev.data.fee.toString(),
          distributable: ev.data.distributable.toString(),
          attended_count: ev.data.attended_count,
          registered_count: ev.data.registered_count,
          finalized_at: iso(tx.blockTime),
        };
      }
    }
  }
  return { results: [...byAttendee.values()], summary };
}

export type IndexDeps = {
  /** Successful transactions that touched the event PDA, with their logs. */
  fetchTxs(event: string): Promise<TxLogs[]>;
  hostOf(event: string): Promise<string | null>;
  upsertResults(rows: ResultRow[]): Promise<void>;
  upsertSummary(row: SummaryRow & { host: string }): Promise<void>;
};

export async function handleIndex(event: string, deps: IndexDeps): Promise<{ status: number; body: object }> {
  try {
    if (new PublicKey(event).toBase58() !== event) throw new Error();
  } catch {
    return { status: 400, body: { error: "That isn't an event address." } };
  }
  const { results, summary } = parseResults(event, await deps.fetchTxs(event));
  if (results.length) await deps.upsertResults(results);
  if (summary) {
    const host = await deps.hostOf(event);
    if (host) await deps.upsertSummary({ ...summary, host });
  }
  return { status: 200, body: { results: results.length, summary: Boolean(summary) } };
}
