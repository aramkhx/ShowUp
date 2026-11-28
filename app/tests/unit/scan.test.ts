import bs58 from "bs58";
import nacl from "tweetnacl";
import { describe, expect, it } from "vitest";
import { failCopy, judge, precheck } from "@/lib/scanner/scan";
import { encodeTicketCode, windowAt } from "@/lib/ticket/code";

const b58 = () => bs58.encode(nacl.randomBytes(32));
const EVENT = b58();
const ATTENDEE = b58();
const key = nacl.sign.keyPair();
const T = 1_800_000_000;
const code = (at = T, event = EVENT) => encodeTicketCode(event, ATTENDEE, windowAt(at), key.secretKey);
const reg = (status: "registered" | "attended" = "registered", ticketPubkey = bs58.encode(key.publicKey)) => ({ ticketPubkey, status, checkedInAt: status === "attended" ? T - 60 : 0 });

describe("door scan", () => {
  it("precheck: garbage and other events fail before any lookup", () => {
    expect(precheck("https://example.com", EVENT)).toEqual({ ok: false, reason: "bad_code" });
    expect(precheck(code(T, b58()), EVENT)).toEqual({ ok: false, reason: "wrong_event" });
    expect(precheck(code(), EVENT)).toEqual({ ok: true, attendee: ATTENDEE });
  });

  it("a fresh code for someone on the list is in", () => {
    expect(judge(code(), EVENT, reg(), T)).toEqual({ ok: true, attendee: ATTENDEE });
  });

  it("no registration: not on the list", () => {
    expect(judge(code(), EVENT, null, T)).toMatchObject({ ok: false, reason: "not_on_list" });
  });

  it("old code: expired; future code: early", () => {
    expect(judge(code(T - 120), EVENT, reg(), T)).toMatchObject({ reason: "expired" });
    expect(judge(code(T + 120), EVENT, reg(), T)).toMatchObject({ reason: "early" });
  });

  it("code signed by another key (re-bound ticket or forgery): bad code", () => {
    expect(judge(code(), EVENT, reg("registered", bs58.encode(nacl.sign.keyPair().publicKey)), T)).toMatchObject({ reason: "bad_code" });
  });

  it("already checked in reports when", () => {
    expect(judge(code(), EVENT, reg("attended"), T)).toEqual({ ok: false, reason: "already_in", attendee: ATTENDEE, at: T - 60 });
  });

  it("every reason has copy", () => {
    for (const r of ["bad_code", "wrong_event", "not_on_list", "expired", "early", "already_in"] as const) {
      expect(failCopy(r).title.length).toBeGreaterThan(0);
    }
    expect(failCopy("already_in", "18:35").why).toContain("18:35");
  });
});
