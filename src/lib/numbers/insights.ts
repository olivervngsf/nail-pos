// Owner Insights (Numbers v2, Dec 1; board https://claude.ai/artifact/4A74YqKvHnaeR8HWsPqZy1, Oliver picked A + B + C + D).
// Pure functions over the same raw facts as kpis.ts: which services sell, what moved sales, busy + quiet hours, where new
// clients came from, add-on rate per tech, ideas for this week and the report card grades. Facts only — the owner decides.
import { cameBack, kpis, staffTable, type Facts, type FactTicket, type Range } from "./kpis";

const DAY = 86_400_000;
const inR = (iso: string, r: Range) => { const t = new Date(iso).getTime(); return t >= r.from.getTime() && t < r.to.getTime(); };
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const ticketsIn = (f: Facts, r: Range) => f.tickets.filter((x) => inR(x.paidAt, r));
const svcLines = (t: FactTicket) => t.lines.filter((l) => l.kind === "service");

/** Too early: the compare period has no paid tickets (new salon) → show counts, never "▼ 100%". */
export const tooEarly = (f: Facts, cmp: Range) => ticketsIn(f, cmp).length === 0;

/* ---------- services ---------- */
export type ServiceTag = "top" | "rising" | "falling" | "steady" | "new";
export type ServiceStat = { name: string; sold: number; cents: number; cmpCents: number; share: number; pct: number | null; delta: number; tag: ServiceTag; weeks: number[]; techs: { name: string; n: number }[] };

/** Every service sold in `cur` (by line name), vs the same service in `cmp`; 8 weekly totals up to cur.to for the trend line. */
export function serviceStats(f: Facts, cur: Range, cmp: Range): ServiceStat[] {
  const names = new Map(f.staff.map((s) => [s.id, s.name]));
  const agg = (r: Range) => {
    const m = new Map<string, { sold: number; cents: number; techs: Map<string, number> }>();
    for (const t of ticketsIn(f, r)) for (const l of svcLines(t)) {
      const k = (l.name || "Service").trim();
      const v = m.get(k) ?? { sold: 0, cents: 0, techs: new Map() };
      v.sold++; v.cents += l.cents;
      if (l.staff) v.techs.set(l.staff, (v.techs.get(l.staff) ?? 0) + 1);
      m.set(k, v);
    }
    return m;
  };
  const a = agg(cur), b = agg(cmp);
  const total = sum([...a.values()].map((v) => v.cents)) || 1;
  const end = cur.to.getTime();
  const weeks = (name: string) => Array.from({ length: 8 }, (_, i) => {
    const r = { from: new Date(end - (8 - i) * 7 * DAY), to: new Date(end - (7 - i) * 7 * DAY) };
    return sum(ticketsIn(f, r).flatMap((t) => svcLines(t).filter((l) => (l.name || "Service").trim() === name).map((l) => l.cents)));
  });
  const rows = [...a.entries()].map(([name, v]) => {
    const prev = b.get(name)?.cents ?? 0;
    const pct = prev ? Math.round(((v.cents - prev) / prev) * 100) : null;
    const tag: ServiceTag = !prev ? "new" : pct! >= 15 ? "rising" : pct! <= -10 ? "falling" : "steady";
    const techs = [...v.techs.entries()].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([id, n]) => ({ name: names.get(id) ?? "—", n }));
    const row: ServiceStat = { name, sold: v.sold, cents: v.cents, cmpCents: prev, share: Math.round((v.cents / total) * 100), pct, delta: v.cents - prev, tag, weeks: weeks(name), techs };
    return row;
  }).sort((x, y) => y.cents - x.cents);
  if (rows[0]) rows[0].tag = rows[0].tag === "rising" ? "rising" : "top";
  // Services sold before but not now still moved sales (down to $0).
  for (const [name, v] of b) if (!a.has(name)) rows.push({ name, sold: 0, cents: 0, cmpCents: v.cents, share: 0, pct: -100, delta: -v.cents, tag: "falling", weeks: weeks(name), techs: [] });
  return rows;
}

/** What moved sales: the biggest service changes vs before (up first, then down). */
export function drivers(stats: ServiceStat[], n = 6) {
  return [...stats].filter((s) => s.delta !== 0).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)).slice(0, n).sort((x, y) => y.delta - x.delta)
    .map((s) => ({ name: s.name, delta: s.delta }));
}

/* ---------- busy hours ---------- */
export const HOURS = Array.from({ length: 11 }, (_, i) => 9 + i); // 9 AM … 7 PM
export type Heat = { rows: { day: number; cells: { n: number; level: 0 | 1 | 2 | 3 | 4; quiet: boolean }[] }[]; quiet: { day: number; from: number; to: number } | null; full: { day: number; hour: number } | null };
/** Tickets started per weekday × hour (Mon first). Quiet window = the weekday 3-hour block with the fewest tickets between 11 AM and 5 PM. */
export function heat(f: Facts, r: Range): Heat {
  const grid = Array.from({ length: 7 }, () => HOURS.map(() => 0));
  for (const t of ticketsIn(f, r)) {
    const d = new Date(t.paidAt), h = HOURS.indexOf(d.getHours());
    if (h >= 0) grid[(d.getDay() + 6) % 7][h]++;
  }
  const max = Math.max(1, ...grid.flat());
  let quiet: Heat["quiet"] = null, best = Infinity;
  if (grid.flat().some((n) => n > 0)) for (let day = 0; day < 5; day++) for (let h = 2; h <= 5; h++) {
    const s = grid[day][h] + grid[day][h + 1] + grid[day][h + 2];
    if (s < best) { best = s; quiet = { day, from: HOURS[h], to: HOURS[h] + 3 }; }
  }
  let full: Heat["full"] = null, top = 0;
  grid.forEach((row, day) => row.forEach((n, i) => { if (n > top) { top = n; full = { day, hour: HOURS[i] }; } }));
  return {
    rows: grid.map((row, day) => ({ day, cells: row.map((n, i) => ({ n, level: (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4))) as 0 | 1 | 2 | 3 | 4,
      quiet: !!quiet && quiet.day === day && HOURS[i] >= quiet.from && HOURS[i] < quiet.to })) })),
    quiet, full,
  };
}

/* ---------- clients ---------- */
export function sources(f: Facts, r: Range) {
  const m = new Map<string, number>();
  for (const t of ticketsIn(f, r)) if (t.newClient) { const k = t.source ?? "walk_in"; m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()].map(([source, n]) => ({ source, n })).sort((a, b) => b.n - a.n);
}
/** New / came back / regulars (4+ visits in the last 12 weeks) / no name on the ticket. */
export function clientMix(f: Facts, r: Range) {
  const t = ticketsIn(f, r);
  const visitsBy = new Map<string, number>();
  for (const v of f.visits) if (new Date(v.at).getTime() < r.to.getTime()) visitsBy.set(v.client, (visitsBy.get(v.client) ?? 0) + 1);
  const named = t.filter((x) => x.client);
  const regulars = new Set(named.filter((x) => (visitsBy.get(x.client!) ?? 0) >= 4).map((x) => x.client!));
  return { visits: t.length, new: named.filter((x) => x.newClient).length, back: named.filter((x) => !x.newClient).length, regulars: regulars.size, noName: t.length - named.length };
}
/** Weeks past their usual visit (gap) for a lost regular. */
export function weeksLate(lastVisit: string | undefined, gapDays: number | null | undefined, now: Date) {
  if (!lastVisit) return null;
  const since = (now.getTime() - new Date(lastVisit).getTime()) / DAY;
  return Math.max(0, Math.round((since - (gapDays ?? 21)) / 7));
}

/* ---------- team ---------- */
/** Add-on rate per tech: share of their tickets with 2+ service lines (an extra like French tip). */
export function addOns(f: Facts, r: Range) {
  const t = ticketsIn(f, r);
  const per = f.staff.map((s) => {
    const mine = t.filter((x) => svcLines(x).some((l) => l.staff === s.id));
    const extra = mine.filter((x) => svcLines(x).filter((l) => l.staff === s.id).length >= 2).length;
    return { id: s.id, name: s.name, tickets: mine.length, pct: mine.length ? Math.round((extra / mine.length) * 100) : null };
  }).filter((x) => x.tickets > 0);
  const all = t.filter((x) => svcLines(x).length > 0);
  const team = all.length ? Math.round((all.filter((x) => svcLines(x).length >= 2).length / all.length) * 100) : null;
  const avgWith = all.filter((x) => svcLines(x).length >= 2), avgWithout = all.filter((x) => svcLines(x).length < 2);
  return { per: per.sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0)), team,
    avgWith: avgWith.length ? Math.round(sum(avgWith.map((x) => x.sales)) / avgWith.length) : null,
    avgWithout: avgWithout.length ? Math.round(sum(avgWithout.map((x) => x.sales)) / avgWithout.length) : null };
}

/* ---------- daily series for the line chart ---------- */
/** Sales per day of `cur` (hours for a single day) next to the same slot in `cmp`. */
export function dailySales(f: Facts, cur: Range, cmp: Range, hourly: boolean) {
  const step = hourly ? 3_600_000 : DAY;
  const start = (r: Range) => hourly ? new Date(r.from.getTime() + 9 * 3_600_000) : r.from;
  const n = hourly ? 11 : Math.round((cur.to.getTime() - cur.from.getTime()) / DAY);
  const at = (r: Range, i: number) => { const a = start(r).getTime() + i * step; return { from: new Date(a), to: new Date(a + step) }; };
  return Array.from({ length: n }, (_, i) => {
    const a = at(cur, i), b = at(cmp, i);
    const ta = ticketsIn(f, a);
    return { from: a.from, cents: sum(ta.map((x) => x.sales)), cmpCents: sum(ticketsIn(f, b).map((x) => x.sales)), tickets: ta.length };
  });
}

/* ---------- ideas + report card ---------- */
export type Idea =
  | { kind: "promote"; service: string; pct: number }
  | { kind: "quiet"; day: number; from: number; to: number; pct: number }
  | { kind: "bringBack"; n: number; texts: number }
  | { kind: "addOn"; best: string; bestPct: number; team: number };
/** Up to 4 ideas, each from a fact on this screen. None is made up: no fact = no card. */
export function ideas(f: Facts, cur: Range, cmp: Range): Idea[] {
  const out: Idea[] = [];
  const rising = serviceStats(f, cur, cmp).filter((s) => s.tag === "rising" && s.sold >= 3).sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))[0];
  if (rising) out.push({ kind: "promote", service: rising.name, pct: rising.pct ?? 0 });
  const h = heat(f, cur);
  if (h.quiet && h.full) {
    const cell = (d: number, hr: number) => h.rows[d].cells[HOURS.indexOf(hr)].n;
    const q = (cell(h.quiet.day, h.quiet.from) + cell(h.quiet.day, h.quiet.from + 1) + cell(h.quiet.day, h.quiet.from + 2)) / 3;
    const full = cell(h.full.day, h.full.hour) || 1;
    const pct = Math.round((q / full) * 100);
    if (pct < 60) out.push({ kind: "quiet", ...h.quiet, pct });
  }
  if (f.lost.length) out.push({ kind: "bringBack", n: f.lost.length, texts: f.lost.filter((x) => x.textsOk).length });
  const a = addOns(f, cur);
  const best = a.per[0];
  if (best && best.pct !== null && a.team !== null && best.pct - a.team >= 8) out.push({ kind: "addOn", best: best.name, bestPct: best.pct, team: a.team });
  return out.slice(0, 4);
}

export type Grade = "good" | "watch" | "bad";
export type Grades = Record<"money" | "clients" | "services" | "busy" | "team" | "marketing", Grade>;
/** Report card: one plain grade per area from the numbers (never colour alone: the screen adds ✓ / ! / ✕ + a word). */
export function grades(f: Facts, cur: Range, cmp: Range): Grades {
  const a = kpis(f, cur), b = kpis(f, cmp);
  const pct = (x: number, y: number) => (y ? ((x - y) / y) * 100 : 0);
  const g = (v: number, watch: number, bad: number): Grade => (v <= bad ? "bad" : v <= watch ? "watch" : "good");
  const s = serviceStats(f, cur, cmp);
  const rising = s.filter((x) => x.tag === "rising").length, falling = s.filter((x) => x.tag === "falling").length;
  const back = cameBack(f.visits, cur.to).pct;
  const newA = ticketsIn(f, cur).filter((x) => x.newClient).length, newB = ticketsIn(f, cmp).filter((x) => x.newClient).length;
  const team = staffTable(f, cur), teamB = staffTable(f, cmp);
  const ph = (rows: typeof team) => { const h = sum(rows.map((r) => r.hours)); return h ? sum(rows.map((r) => r.sales)) / h : 0; };
  return {
    money: g(pct(a.sales, b.sales), 0, -20),
    clients: back === null ? (f.lost.length > 10 ? "watch" : "good") : back >= 50 && f.lost.length <= 10 ? "good" : back >= 30 ? "watch" : "bad",
    services: rising >= falling ? "good" : falling - rising >= 5 ? "bad" : "watch",
    busy: a.walkOuts === 0 ? "good" : a.walkOuts <= Math.max(3, a.walkIns * 0.05) ? "watch" : "bad",
    team: g(pct(ph(team), ph(teamB)), -2, -20),
    marketing: g(pct(newA, newB), -5, -40),
  };
}
