// Dates in the designs' style: "Thu 10 Dec", "18:30", "Thu 10 Dec, 18:30". Viewer's time zone.

const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
const dayShort = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const dom = new Intl.DateTimeFormat("en-GB", { day: "numeric" });

const d = (unixSec: number) => new Date(unixSec * 1000);
/** Intl puts a comma after the weekday in some engines ("Thu, 10 Dec"); the designs don't. */
const clean = (s: string) => s.replace(",", "");

export const fmtDay = (t: number) => clean(day.format(d(t))); // "Thu 10 Dec"
export const fmtDayShort = (t: number) => dayShort.format(d(t)); // "10 Dec"
export const fmtTime = (t: number) => time.format(d(t)); // "18:30"
export const fmtWeekday = (t: number) => weekday.format(d(t)); // "Thu"
export const fmtDayTime = (t: number) => `${fmtDay(t)}, ${fmtTime(t)}`; // "Thu 10 Dec, 18:30"
export const fmtWeekdayTime = (t: number) => `${fmtWeekday(t)} ${fmtTime(t)}`; // "Sat 10:00"
export const dayOfMonth = (t: number) => Number(dom.format(d(t))); // 10
export const fmtRange = (start: number, end: number) => `${fmtTime(start)}–${fmtTime(end)}`; // "18:30–21:00"

export const nowSec = () => Math.floor(Date.now() / 1000);
