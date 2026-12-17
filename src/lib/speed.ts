// Tap speed for Founder Admin → Speed (Oliver, Dec 17: "a live speed dashboard, not a page Claude refreshes").
// Every server call the app makes through rpc() is timed here: only the call's name, how long it took and whether it
// failed. Nothing about what is on screen, no salon data. DeviceBeat sends the samples every few minutes
// (speed_report) and starts again from zero. Pure helpers (percentiles, jobs + goals, status) are shared with the page.
export const MAX_SAMPLES = 200;          // per call name per report: enough for a good "slowest 1 in 20"
export const MAX_MS = 120_000;

type Bucket = { ms: number[]; errors: number };
let buf: Record<string, Bucket> = {};

/** Called by rpc() after every server call. */
export function timeCall(fn: string, ms: number, ok: boolean) {
  if (!/^[a-z0-9_]{1,60}$/.test(fn) || !Number.isFinite(ms) || ms < 0) return;
  const b = (buf[fn] ??= { ms: [], errors: 0 });
  if (!ok) b.errors = Math.min(b.errors + 1, 500);
  const v = Math.min(Math.round(ms), MAX_MS);
  // Past the cap keep a fair spread: replace a random sample (reservoir), so a busy device doesn't only send its first taps.
  if (b.ms.length < MAX_SAMPLES) b.ms.push(v); else b.ms[Math.floor(Math.random() * MAX_SAMPLES)] = v;
}

export type SpeedJob = { fn: string; ms: number[]; errors: number };
/** Samples so far, and start again from zero. */
export function takeSpeed(): SpeedJob[] | null {
  const out = Object.entries(buf).map(([fn, b]) => ({ fn, ms: b.ms, errors: b.errors }));
  buf = {};
  return out.length ? out : null;
}
/** Sending failed (offline): keep them for the next report. */
export function giveBackSpeed(jobs: SpeedJob[]) {
  for (const j of jobs) { for (const v of j.ms) timeCall(j.fn, v, true); if (buf[j.fn]) buf[j.fn].errors = Math.min(buf[j.fn].errors + j.errors, 500); }
}
export function resetSpeed() { buf = {}; }

/** The p-th percentile (0–100) of a list of ms, nearest rank. Empty → null. */
export function pct(list: number[], p: number): number | null {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
}

/** Jobs people feel, with their goal (slowest 1 in 20 taps). Calls not listed here show under their own name. */
export const JOBS: { key: string; label: string; goalMs: number; fns: string[] }[] = [
  { key: "booking", label: "Booking page open times", goalMs: 500, fns: ["book_slots", "book_slots_group", "book_move_slots", "my_slots"] },
  { key: "search", label: "Client search", goalMs: 500, fns: ["client_list", "client_lookup", "my_clients"] },
  { key: "client", label: "Open a client", goalMs: 500, fns: ["client_profile"] },
  { key: "today", label: "Today: needs attention", goalMs: 1000, fns: ["today_attention", "today_staff"] },
  { key: "calendar", label: "Calendar + bookings", goalMs: 1000, fns: ["appt_list", "appt_changes", "my_appts"] },
  { key: "save", label: "Save a ticket / booking", goalMs: 1000, fns: ["save_ticket", "appt_save", "staff_book", "book_create"] },
  { key: "tech", label: "Tech adds a service", goalMs: 1000, fns: ["tech_ticket", "tech_add_service", "tech_add_custom", "tech_ready", "tech_start"] },
  { key: "pin", label: "PIN unlock + clock in", goalMs: 1000, fns: ["pin_unlock", "pin_clock"] },
  { key: "numbers", label: "Owner Numbers", goalMs: 2000, fns: ["numbers_facts"] },
];
export const DEFAULT_GOAL_MS = 1000;
export function jobOf(fn: string) { return JOBS.find((j) => j.fns.includes(fn)) ?? null; }

export type Status = "ok" | "watch" | "bad" | "wait";
/** Slowest 1 in 20 against the goal: at or under = ok, up to 2× = close, more = needs work. No taps = not yet. */
export function statusOf(p95: number | null, goalMs: number, errorRate = 0): Status {
  if (p95 == null) return "wait";
  if (errorRate >= 0.05 || p95 > goalMs * 2) return "bad";
  if (p95 > goalMs || errorRate >= 0.01) return "watch";
  return "ok";
}

/** "0.37 s" / "2.9 s" / "14 s" / "120 ms". */
export function secs(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 100) return `${Math.round(ms)} ms`;
  const s = ms / 1000;
  return `${s < 1 ? s.toFixed(2) : s < 10 ? s.toFixed(1) : Math.round(s)} s`;
}
