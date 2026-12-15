// Tech app · My day (Tech App board T2): the rows of one day in time order, with free gaps of 30+ min between my
// clients and a "now" line on today. Pure, so it is tested and the same on every phone.
import type { Appt } from "./appts";

export type DayRow = { kind: "appt"; a: Appt } | { kind: "gap"; from: string; to: string } | { kind: "now" };

const ms = (iso: string) => new Date(iso).getTime();

/** Rows for one day. `now` (ms) = draw the now line (only pass it for today). Gaps of `gapMin`+ minutes. */
export function dayRows(list: Appt[], now?: number, gapMin = 30): DayRow[] {
  const sorted = [...list].sort((x, y) => ms(x.start) - ms(y.start));
  const rows: DayRow[] = [];
  let nowPlaced = now === undefined;
  const placeNow = (beforeMs: number) => {
    if (!nowPlaced && now! < beforeMs) { rows.push({ kind: "now" }); nowPlaced = true; }
  };
  sorted.forEach((a, i) => {
    placeNow(ms(a.start));
    rows.push({ kind: "appt", a });
    const nx = sorted[i + 1];
    if (nx && ms(nx.start) - ms(a.end) >= gapMin * 60000) {
      // Now falls in this free time: the line goes just above the gap (the gap is still open to book).
      placeNow(ms(nx.start));
      rows.push({ kind: "gap", from: a.end, to: nx.start });
    }
  });
  if (!nowPlaced && sorted.length) rows.push({ kind: "now" });
  return rows;
}

/** Whole minutes from `fromIso` to now (never below 0). */
export const minsSince = (fromIso: string, now = Date.now()) => Math.max(0, Math.round((now - ms(fromIso)) / 60000));

/** Whole minutes until `iso` (negative = already started). */
export const minsUntil = (iso: string, now = Date.now()) => Math.round((ms(iso) - now) / 60000);

/** "45 min", "1h 20 min", "2h" (no space before h: house style). `min` = the word for minutes ("phút" in Vietnamese). */
export function fmtMins(m: number, min = "min"): string {
  const n = Math.max(0, Math.round(m));
  const h = Math.floor(n / 60), r = n % 60;
  if (!h) return `${r} ${min}`;
  return r ? `${h}h ${r} ${min}` : `${h}h`;
}

/** Why a tech can't change this booking now (same order as the database's _tech_appt_lock), or null. */
export type Lock = "paid" | "started" | null;
export function lockOf(a: Pick<Appt, "status" | "ticketStatus">): Lock {
  if (a.ticketStatus && a.ticketStatus !== "open") return "paid";
  if (a.status !== "booked" && a.status !== "confirmed") return "started";
  return null;
}

/** My calendar (tech phone PR 3, Dec 14): the desk calendar's block look for one booking, so a tech reads the phone
 *  the same way as the salon iPad. chair = blue (in the chair), late = time ran out (orange light), fin = tech tapped
 *  Finish (amber), here = checked in, conf / msg / unconf = confirmed / messaged / nobody reached them, paid, blocked. */
export type TechKind = "blocked" | "paid" | "fin" | "late" | "chair" | "here" | "conf" | "msg" | "unconf";
export function techKind(a: Pick<Appt, "status" | "ticketStatus" | "readyAt" | "ticketReady" | "arrivedAt" | "messagedAt" | "end">, now?: number): TechKind {
  if (a.status === "blocked") return "blocked";
  if (a.status === "done" || (a.ticketStatus && a.ticketStatus !== "open")) return "paid";
  if (a.status === "arrived") {
    if (a.readyAt || a.ticketReady) return "fin";
    return now !== undefined && ms(a.end) <= now ? "late" : "chair";
  }
  if (a.arrivedAt) return "here";
  return a.status === "confirmed" ? "conf" : a.messagedAt ? "msg" : "unconf";
}

/** Desk class for a kind (globals.css `.cb.*`). */
export const KIND_CLASS: Record<TechKind, string> = { blocked: "blocked", paid: "paid", fin: "ready fin", late: "ready", chair: "chair", here: "here", conf: "conf", msg: "msg", unconf: "unconf" };

/** Hours the day grid shows: 9 AM – 7 PM, stretched to the first booking / last end (and now on today). */
export function gridHours(list: Pick<Appt, "start" | "end">[], now?: number): [number, number] {
  let lo = 9, hi = 19;
  const hr = (d: Date) => d.getHours() + d.getMinutes() / 60;
  for (const a of list) { lo = Math.min(lo, Math.floor(hr(new Date(a.start)))); hi = Math.max(hi, Math.ceil(hr(new Date(a.end)))); }
  if (now !== undefined) { const h = hr(new Date(now)); lo = Math.min(lo, Math.floor(h)); hi = Math.max(hi, Math.ceil(h + 0.01)); }
  return [Math.max(0, lo), Math.min(24, hi)];
}

/** Free slots of `gapMin`+ minutes on a day: between bookings, plus from now (today) to the first one and after the last one until `closeHr`. */
export function freeSlots(list: Pick<Appt, "start" | "end" | "status">[], day: string, opts: { now?: number; openHr?: number; closeHr?: number; gapMin?: number } = {}): { from: number; to: number }[] {
  const { now, openHr = 9, closeHr = 19, gapMin = 30 } = opts;
  const base = new Date(`${day}T00:00:00`).getTime();
  let cur = base + openHr * 3600000;
  const end = base + closeHr * 3600000;
  if (now !== undefined) cur = Math.max(cur, Math.ceil(now / (15 * 60000)) * 15 * 60000);
  const out: { from: number; to: number }[] = [];
  const busy = list.map((a) => [ms(a.start), ms(a.end)] as const).sort((x, y) => x[0] - y[0]);
  for (const [s, e] of busy) {
    if (s - cur >= gapMin * 60000 && cur < end) out.push({ from: cur, to: Math.min(s, end) });
    cur = Math.max(cur, e);
  }
  if (end - cur >= gapMin * 60000) out.push({ from: cur, to: end });
  return out;
}
