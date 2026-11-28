import { describe, expect, it } from "vitest";
import fixture from "./fixtures/settle-txs.json";
import { handleIndex, parseResults, type ResultRow, type SummaryRow } from "@/lib/api/indexer";

// Real devnet transactions from settling a 4-person test event: finalize, one claim tx for
// the 3 who came (2 USDC deposits, 10 % fee on the no-show's 2 USDC), one no-show.
const EVENT = fixture.event;

describe("parseResults", () => {
  it("parses EventFinalized, Claimed and NoShowMarked", () => {
    const { results, summary } = parseResults(EVENT, fixture.txs);
    expect(summary).toMatchObject({ fee: "200000", distributable: "1800000", attended_count: 3, registered_count: 4 });
    expect(results.filter((r) => r.outcome === "attended").map((r) => r.payout)).toEqual(["2600000", "2600000", "2600000"]);
    expect(results.filter((r) => r.outcome === "no_show")).toEqual([expect.objectContaining({ deposit: "2000000", payout: "0" })]);
    expect(new Set(results.map((r) => r.attendee)).size).toBe(4);
  });

  it("ignores events for other event PDAs", () => {
    expect(parseResults("11111111111111111111111111111111", fixture.txs)).toEqual({ results: [], summary: null });
  });

  it("is idempotent: the same transactions twice give the same rows", () => {
    expect(parseResults(EVENT, [...fixture.txs, ...fixture.txs])).toEqual(parseResults(EVENT, fixture.txs));
  });
});

describe("handleIndex", () => {
  it("upserts results and the summary with the host", async () => {
    const results: ResultRow[] = [];
    const summaries: (SummaryRow & { host: string })[] = [];
    const deps = {
      fetchTxs: async () => fixture.txs,
      hostOf: async () => "Host1111111111111111111111111111111111111111",
      upsertResults: async (r: ResultRow[]) => void results.push(...r),
      upsertSummary: async (s: SummaryRow & { host: string }) => void summaries.push(s),
    };
    expect(await handleIndex(EVENT, deps)).toEqual({ status: 200, body: { results: 4, summary: true } });
    expect(summaries[0].host).toMatch(/^Host/);
    expect((await handleIndex("not-a-key", deps)).status).toBe(400);
  });
});
