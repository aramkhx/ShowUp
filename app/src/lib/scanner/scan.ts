// Judging one scanned code at the door. Pure: the screen fetches the Registration and
// passes it in. Order: shape and event first (no lookup needed), then the list, then the
// code's freshness and signature, then whether they're already in.
import { attendeeOf, decodeTicketCode, verifyTicketCode } from "@/lib/ticket/code";

export type FailReason = "bad_code" | "wrong_event" | "not_on_list" | "expired" | "early" | "already_in";

export type ScanJudgement = { ok: true; attendee: string } | { ok: false; reason: FailReason; attendee?: string; at?: number };

export type RegForScan = { ticketPubkey: string; status: "registered" | "attended"; checkedInAt: number } | null;

/** Step 1, before any lookup: which attendee to fetch, or why not. */
export function precheck(code: string, eventPda: string): ScanJudgement {
  const d = decodeTicketCode(code);
  if (!d) return { ok: false, reason: "bad_code" };
  if (d.event !== eventPda) return { ok: false, reason: "wrong_event" };
  return { ok: true, attendee: d.attendee };
}

/** Step 2, with the attendee's Registration (null when they have none for this event). */
export function judge(code: string, eventPda: string, reg: RegForScan, nowSec: number): ScanJudgement {
  const pre = precheck(code, eventPda);
  if (!pre.ok) return pre;
  const attendee = attendeeOf(code)!;
  if (!reg) return { ok: false, reason: "not_on_list", attendee };
  const check = verifyTicketCode(code, eventPda, reg.ticketPubkey, nowSec);
  if (check === "expired" || check === "early") return { ok: false, reason: check, attendee };
  if (check !== "ok") return { ok: false, reason: "bad_code", attendee };
  if (reg.status === "attended") return { ok: false, reason: "already_in", attendee, at: reg.checkedInAt };
  return { ok: true, attendee };
}

/** failed-scan.png copy: title, why, and what to do next. */
export function failCopy(reason: FailReason, at?: string): { title: string; why: string; next: string } {
  switch (reason) {
    case "expired":
      return {
        title: "Code expired",
        why: "This code is more than 30 seconds old, so it might be a screenshot.",
        next: "Ask them to open their ticket again. A fresh code appears on its own.",
      };
    case "early":
      return {
        title: "Code not valid yet",
        why: "This code is from the future, so their phone's clock is probably wrong.",
        next: "Ask them to set their phone's time to automatic, then show the ticket again.",
      };
    case "not_on_list":
      return {
        title: "Not on the list",
        why: "This wallet has no RSVP for this event.",
        next: "Try Find by name. If they're not there, they can RSVP now if spots are left.",
      };
    case "already_in":
      return {
        title: "Already in",
        why: at ? `This ticket was checked in at ${at}.` : "This ticket was already checked in.",
        next: "If someone else is showing their ticket, ask both of them for ID.",
      };
    case "wrong_event":
      return {
        title: "Wrong event",
        why: "This ticket is for a different event.",
        next: "Ask them to open their ticket for this event in ShowUp.",
      };
    case "bad_code":
      return {
        title: "Not a valid ticket",
        why: "This code isn't a ShowUp ticket, or its signature doesn't match.",
        next: "Ask them to open their ticket in ShowUp and show the code again.",
      };
  }
}
