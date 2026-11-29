import bs58 from "bs58";
import nacl from "tweetnacl";
import { describe, expect, it } from "vitest";
import {
  attendeeOf,
  decodeTicketCode,
  encodeTicketCode,
  secondsUntilNextWindow,
  verifyTicketCode,
  windowAt,
} from "../src/ticket/code";

const EVENT = "G7xsM32grkhuYSVtsMD7RUydoRQjkP2nW4TanfouZwAm";
const OTHER_EVENT = "6UFugtyfinc2kFiaeKEGyDBgQmY1qH1pfoHAm5t8gyLa";
const ATTENDEE = "DUWVSYBqSmoRmPtot3MMqCaDbwtEG4jcCVyakKqALGxT";
const T = 1_800_000_000; // a window boundary: 1_800_000_000 / 15 = 120_000_000
const key = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(3));
const pub = bs58.encode(key.publicKey);

function codeAt(t: number, event = EVENT) {
  return encodeTicketCode(event, ATTENDEE, windowAt(t), key.secretKey);
}

describe("windows", () => {
  it("are 15 seconds and count down to the next one", () => {
    expect(windowAt(T)).toBe(120_000_000);
    expect(windowAt(T + 14)).toBe(120_000_000);
    expect(windowAt(T + 15)).toBe(120_000_001);
    expect(secondsUntilNextWindow(T)).toBe(15);
    expect(secondsUntilNextWindow(T + 3)).toBe(12);
  });
});

describe("encode / decode", () => {
  it("uses the su1 format and round-trips", () => {
    const code = codeAt(T);
    expect(code.split(".")).toHaveLength(5);
    expect(code.startsWith(`su1.${EVENT}.${ATTENDEE}.120000000.`)).toBe(true);
    expect(decodeTicketCode(code)).toMatchObject({ event: EVENT, attendee: ATTENDEE, window: 120_000_000 });
    expect(attendeeOf(code)).toBe(ATTENDEE);
  });

  it("rejects garbage", () => {
    for (const bad of ["", "hello", "su1.a.b.c.d", `su2.${EVENT}.${ATTENDEE}.1.x`, `su1.${EVENT}.${ATTENDEE}.-1.${"1".repeat(88)}`]) {
      expect(decodeTicketCode(bad)).toBeNull();
      expect(verifyTicketCode(bad, EVENT, pub, T)).toBe("malformed");
    }
  });
});

describe("verifyTicketCode (decision 8: ±30 s skew)", () => {
  it("accepts the current window", () => {
    expect(verifyTicketCode(codeAt(T), EVENT, pub, T)).toBe("ok");
    expect(verifyTicketCode(codeAt(T), EVENT, pub, T + 14)).toBe("ok");
  });

  it("accepts up to 30 s after the window ends, then expires", () => {
    // window [T, T+15): valid until T+15+30
    expect(verifyTicketCode(codeAt(T), EVENT, pub, T + 45)).toBe("ok");
    expect(verifyTicketCode(codeAt(T), EVENT, pub, T + 46)).toBe("expired");
    expect(verifyTicketCode(codeAt(T), EVENT, pub, T + 3600)).toBe("expired");
  });

  it("accepts a phone clock up to 30 s ahead, not more", () => {
    expect(verifyTicketCode(codeAt(T), EVENT, pub, T - 30)).toBe("ok");
    expect(verifyTicketCode(codeAt(T), EVENT, pub, T - 31)).toBe("early");
  });

  it("rejects another event's code", () => {
    expect(verifyTicketCode(codeAt(T, OTHER_EVENT), EVENT, pub, T)).toBe("wrong_event");
  });

  it("rejects a code signed by a different key (screenshot of someone else's ticket key)", () => {
    const other = bs58.encode(nacl.sign.keyPair().publicKey);
    expect(verifyTicketCode(codeAt(T), EVENT, other, T)).toBe("bad_signature");
  });

  it("rejects a tampered attendee or window", () => {
    const [p, e, , w, s] = codeAt(T).split(".");
    const otherAttendee = bs58.encode(nacl.sign.keyPair().publicKey);
    expect(verifyTicketCode([p, e, otherAttendee, w, s].join("."), EVENT, pub, T)).toBe("bad_signature");
    // Bumping the window to look fresh breaks the signature.
    const later = [p, e, ATTENDEE, String(Number(w) + 10), s].join(".");
    expect(verifyTicketCode(later, EVENT, pub, T + 150)).toBe("bad_signature");
  });
});
