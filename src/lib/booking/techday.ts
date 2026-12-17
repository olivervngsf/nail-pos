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

/* ---------- Tech calendar like the desk (PR 6, Dec 14, Oliver: "click, drag and drop to book … same as owner's") ---------- */

/** One of my bookings the tech may drag (move / stretch) on the phone: not paid or started, booked or confirmed,
 *  not checked in, still to come. The database re-checks all of it (staff_appt_change / tech_set_end). */
export function canDrag(a: Pick<Appt, "status" | "ticketStatus" | "ticketId" | "arrivedAt" | "start">, now: number, mayEdit: boolean): boolean {
  if (!mayEdit || lockOf(a)) return false;
  if (a.ticketId || a.arrivedAt) return false;
  if (a.status !== "booked" && a.status !== "confirmed") return false;
  return ms(a.start) >= now;
}

export const snap15 = (m: number) => Math.round(m / 15) * 15;

/** The earliest start a new / moved booking may take on `day` (minutes of the day): now rounded up to 15 on today,
 *  nothing on a past day (null), else midnight. */
export function floorMin(day: string, now: number): number | null {
  const base = new Date(`${day}T00:00:00`).getTime();
  if (base + 86400000 <= now) return null;
  if (base > now) return 0;
  return Math.ceil((now - base) / 60000 / 15) * 15;
}

type Span = { id: string; start: number; end: number };
/** Where a booking lands after a drag of `dy` minutes (15-min snap, not before `floor`, stays inside the day) and the
 *  booking it would run into (my own other bookings / breaks), if any. */
export function dropAt(b: Span, dy: number, others: Span[], floor: number, dayEnd = 24 * 60): { start: number; end: number; hits: Span | null } {
  const dur = b.end - b.start;
  const start = Math.min(dayEnd - dur, Math.max(floor, snap15(b.start + dy)));
  const end = start + dur;
  const hits = others.find((o) => o.id !== b.id && o.start < end && start < o.end) ?? null;
  return { start, end, hits };
}

/** New end after dragging the bottom edge `dy` minutes: at least 15 min long, never before `floor`, at most 8h. */
export function stretchTo(b: Span, dy: number, others: Span[], floor: number): { end: number; hits: Span | null } {
  const end = Math.min(b.start + 8 * 60, Math.max(b.start + 15, floor, snap15(b.end + dy)));
  const hits = others.find((o) => o.id !== b.id && o.start < end && b.start < o.end) ?? null;
  return { end, hits };
}

/* ---------- Home · Later today (Dec 17, Oliver: "what if the tech has more bookings coming? They should see it") ---------- */

export type LaterRow = { kind: "appt"; a: Appt } | { kind: "gap"; from: number; to: number };

/** The rest of my day under the hero card: my booked / confirmed bookings still to come (not the hero, not ones
 *  in the chair), the first `cap` of them, with free time of `gapMin`+ minutes between them ("Free 12:30–1:15") and
 *  `more` = how many are left for "+N more · See calendar". Breaks and anything else on my day count as busy. */
export function laterToday(list: Appt[], hero: Pick<Appt, "id" | "end"> | null, now: number, cap = 3, gapMin = 30): { rows: LaterRow[]; more: number } {
  const open = (a: Appt) => (a.status === "booked" || a.status === "confirmed") && ms(a.end) > now;
  const items = list.filter((a) => open(a) && a.id !== hero?.id && !a.arrivedAt).sort((x, y) => ms(x.start) - ms(y.start));
  const shown = items.slice(0, cap);
  const busy = list.filter((a) => a.status !== "canceled" && a.status !== "no_show" && a.status !== "walked_out")
    .map((a) => [ms(a.start), ms(a.end)] as const).sort((x, y) => x[0] - y[0]);
  // Free time = not busy, after now (rounded up to 15 min) and after the hero, only up to the last booking shown.
  let cur = Math.max(Math.ceil(now / 900000) * 900000, hero ? ms(hero.end) : 0);
  const rows: LaterRow[] = [];
  for (const a of shown) {
    const s = ms(a.start);
    for (const [bs, be] of busy) {
      if (bs >= s || be <= cur) continue;
      if (bs - cur >= gapMin * 60000) rows.push({ kind: "gap", from: cur, to: bs });
      cur = Math.max(cur, be);
    }
    if (s - cur >= gapMin * 60000) rows.push({ kind: "gap", from: cur, to: s });
    rows.push({ kind: "appt", a });
    cur = Math.max(cur, ms(a.end));
  }
  return { rows, more: items.length - shown.length };
}
