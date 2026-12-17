// Tech phone · My earnings (Dec 14, tech phone 5/5): any dates back and forward (Oliver's date rule), plain dates,
// tickets grouped by day. Pure helpers, tested in techEarnings.test.ts.
import { addDays, isoDay, weekStart, type PayLine } from "@/lib/closeday";

export type EarnRange = { from: string; to: string };
export type EarnPresetKey = "today" | "yesterday" | "week" | "last" | "month" | "lastMonth";

const lastMonthStart = (day: string) => {
  const [y, m] = day.split("-").map(Number);
  return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`;
};

/** The quick picks inside the date picker (same set as the payout sheet). */
export function earnPresets(today = isoDay()): { key: EarnPresetKey; from: string; to: string }[] {
  const wk = weekStart(today), lastWk = addDays(wk, -7), mo = `${today.slice(0, 7)}-01`;
  return [
    { key: "today", from: today, to: today },
    { key: "yesterday", from: addDays(today, -1), to: addDays(today, -1) },
    { key: "week", from: wk, to: today },
    { key: "last", from: lastWk, to: addDays(lastWk, 6) },
    { key: "month", from: mo, to: today },
    { key: "lastMonth", from: lastMonthStart(today), to: addDays(mo, -1) },
  ];
}

/** Days in a range, both ends counted. */
export function rangeDays(r: EarnRange): number {
  const a = new Date(`${r.from}T12:00:00`).getTime(), b = new Date(`${r.to}T12:00:00`).getTime();
  return Math.round((b - a) / 864e5) + 1;
}

/** ‹ › = the same number of days before / after. A whole month steps to the whole month next to it. Never past today. */
export function shiftRange(r: EarnRange, dir: -1 | 1, today = isoDay()): EarnRange {
  const wholeMonth = r.from.endsWith("-01") && addDays(r.to, 1).endsWith("-01") && r.from.slice(0, 7) === r.to.slice(0, 7);
  let next: EarnRange;
  if (wholeMonth || (r.from.endsWith("-01") && r.to === today && r.from.slice(0, 7) === today.slice(0, 7) && dir === -1)) {
    const from = dir === -1 ? lastMonthStart(r.from) : addDays(r.to, 1).slice(0, 7) + "-01";
    const nextMo = (() => { const [y, m] = from.split("-").map(Number); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`; })();
    next = { from, to: addDays(nextMo, -1) };
  } else {
    const n = rangeDays(r) * dir;
    next = { from: addDays(r.from, n), to: addDays(r.to, n) };
  }
  if (next.to > today) next = { from: next.from > today ? today : next.from, to: today };
  return next;
}

export const canGoForward = (r: EarnRange, today = isoDay()) => r.to < today;

/** Tickets newest first, one group per day (the phone's own day). */
export function linesByDay(lines: PayLine[]): { day: string; lines: PayLine[] }[] {
  const out = new Map<string, PayLine[]>();
  for (const l of [...lines].sort((a, b) => b.at.localeCompare(a.at))) {
    const d = isoDay(new Date(l.at));
    out.set(d, [...(out.get(d) ?? []), l]);
  }
  return [...out].map(([day, ls]) => ({ day, lines: ls }));
}

/** Test copy: spread the sample tickets over the picked days (up to 6 days of work), newest on the last day. */
export function demoLines(sample: PayLine[], r: EarnRange): PayLine[] {
  const days = Math.min(6, rangeDays(r));
  const out: PayLine[] = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(r.to, -i);
    sample.forEach((l) => {
      const t = new Date(l.at);
      const at = new Date(`${day}T${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}:00`);
      out.push({ ...l, id: `demo-paid-${l.number - i * 10}`, number: l.number - i * 10, at: at.toISOString() });
    });
  }
  return out;
}

/** Tech Home · today's tickets (Dec 17, Oliver): newest first, only the last `cap`; the rest live in Earnings. */
export function latestTickets(lines: PayLine[] | undefined, cap = 3): { rows: PayLine[]; more: number } {
  const all = [...(lines ?? [])].sort((a, b) => b.at.localeCompare(a.at));
  return { rows: all.slice(0, cap), more: Math.max(0, all.length - cap) };
}
