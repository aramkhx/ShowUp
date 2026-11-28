// Create-event form: local date/time fields -> on-chain schedule, plus validation that
// mirrors the program (now < cancel_deadline <= start < checkin_close). Pure, tested.
import { parseUsdc } from "@/lib/money";

export const CANCEL_OPTIONS = [
  { hours: 1, label: "1 hour before it starts" },
  { hours: 24, label: "24 hours before it starts" },
  { hours: 48, label: "48 hours before it starts" },
  { hours: 168, label: "7 days before it starts" },
] as const;

export type CreateForm = {
  title: string;
  /** "YYYY-MM-DD" (input type=date), in the host's time zone. */
  date: string;
  /** "HH:MM" (input type=time). */
  start: string;
  end: string;
  place: string;
  description: string;
  capacity: number;
  deposit: string;
  cancelHours: number;
};

export type Schedule = { startTs: number; endTs: number; cancelDeadline: number };

/** Local wall-clock date + time -> unix seconds. Null if the fields don't make a real time. */
export function localToUnix(date: string, time: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const dt = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]), 0, 0);
  if (dt.getFullYear() !== Number(d[1]) || dt.getMonth() !== Number(d[2]) - 1 || dt.getDate() !== Number(d[3])) return null;
  return Math.floor(dt.getTime() / 1000);
}

/** unix seconds -> { date: "YYYY-MM-DD", time: "HH:MM" } in local time (for Luma prefill). */
export function unixToLocal(ts: number): { date: string; time: string } {
  const d = new Date(ts * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return { date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time: `${p(d.getHours())}:${p(d.getMinutes())}` };
}

/** End before start means it runs past midnight. */
export function schedule(form: Pick<CreateForm, "date" | "start" | "end" | "cancelHours">): Schedule | null {
  const startTs = localToUnix(form.date, form.start);
  let endTs = localToUnix(form.date, form.end);
  if (startTs === null || endTs === null) return null;
  if (endTs <= startTs) endTs += 24 * 3600;
  return { startTs, endTs, cancelDeadline: startTs - form.cancelHours * 3600 };
}

/** Splits "Rooftop café, Student Union" into place + detail (first comma). */
export function splitPlace(text: string): { place: string; place_detail: string } {
  const t = text.trim();
  const i = t.indexOf(",");
  return i < 0 ? { place: t, place_detail: "" } : { place: t.slice(0, i).trim(), place_detail: t.slice(i + 1).trim() };
}

export type FormErrors = Partial<Record<"title" | "when" | "place" | "capacity" | "deposit", string>>;

export function validate(form: CreateForm, nowSec: number): { errors: FormErrors; schedule: Schedule | null; base: bigint | null } {
  const errors: FormErrors = {};
  if (!form.title.trim()) errors.title = "Give the event a name.";
  else if (form.title.trim().length > 80) errors.title = "Keep the name under 80 characters.";

  const s = schedule(form);
  if (!s) errors.when = "Pick a date, a start time and an end time.";
  else if (s.startTs <= nowSec) errors.when = "The start time has already passed.";
  else if (s.cancelDeadline <= nowSec) {
    errors.when = "Free cancellation would already be over. Pick a shorter window or a later start.";
  }

  const p = splitPlace(form.place);
  if (!p.place) errors.place = "Say where it is.";
  else if (p.place.length > 120 || p.place_detail.length > 120) errors.place = "Keep the place under 120 characters.";

  if (!Number.isInteger(form.capacity) || form.capacity < 1) errors.capacity = "At least one spot.";
  else if (form.capacity > 10_000) errors.capacity = "At most 10,000 spots.";

  const base = parseUsdc(form.deposit);
  if (base === null) errors.deposit = "Enter an amount like 5 or 2.50.";
  else if (base <= 0n) errors.deposit = "The deposit must be more than 0 USDC.";
  else if (base > 1_000_000_000n) errors.deposit = "Keep the deposit under 1,000 USDC.";

  return { errors, schedule: s, base: base && base > 0n ? base : null };
}
