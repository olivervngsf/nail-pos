// Founder Admin → Speed: shapes admin_speed() into what the page shows. Two dashboards, never mixed (Oliver, Dec 17):
// Live = real taps from real salons; Load tests = the same fake test every run (capacity = busy salons at once).
// Pure, tested. Sample data for the test version.
import { DEFAULT_GOAL_MS, JOBS, jobOf, statusOf, type Status } from "@/lib/speed";

export type SpeedRow = { fn: string; n: number; errors: number; p50: number | null; p95: number | null };
export type SalonRow = { id: string | null; name: string; n: number; errors: number; p95: number | null };
export type Point = { t: string; p50: number; p95: number; p99: number; n: number };
export type Run = { id: string; at: string; name: string; capacity: number | null; summary: RunSummary };
export type RunSummary = { p50?: number; p95?: number; errors?: number; screens?: number; screensWanted?: number; salons?: number; minutes?: number; note?: string; url?: string };
export type SpeedData = {
  from: string; to: string; step_min: number;
  total: { n: number; p50: number | null; p95: number | null; p99: number | null; errors: number; calls: number; salons: number };
  series: Point[]; jobs: SpeedRow[]; salons: SalonRow[];
  busiest: { at: string; salons: number } | null; runs: Run[];
};

export const CAPACITY_GOAL = 100;   // busy salons at once: 2× the 50-salon plan
export const TAP_GOAL_MS = 1000;    // slowest 1 in 20 taps, whole app

export type JobLine = { key: string; label: string; goalMs: number; n: number; errors: number; p50: number | null; p95: number | null; status: Status };
/** Group call names into the jobs people feel. A job's speed = its slowest call (worst p95), taps + errors summed. */
export function jobLines(rows: SpeedRow[]): JobLine[] {
  const out: JobLine[] = JOBS.map((j) => {
    const mine = rows.filter((r) => j.fns.includes(r.fn));
    const n = mine.reduce((a, r) => a + r.n, 0), errors = mine.reduce((a, r) => a + r.errors, 0);
    const p95 = mine.length ? Math.max(...mine.map((r) => r.p95 ?? 0)) : null;
    const p50 = mine.length ? Math.max(...mine.map((r) => r.p50 ?? 0)) : null;
    return { key: j.key, label: j.label, goalMs: j.goalMs, n, errors, p50, p95, status: statusOf(n ? p95 : null, j.goalMs, n ? errors / n : 0) };
  });
  return out;
}
/** Calls not in a job, slowest first (top 6): where a new slow screen shows up first. */
export function otherCalls(rows: SpeedRow[]) {
  return rows.filter((r) => !jobOf(r.fn)).sort((a, b) => (b.p95 ?? 0) - (a.p95 ?? 0)).slice(0, 6)
    .map((r) => ({ ...r, status: statusOf(r.p95, DEFAULT_GOAL_MS, r.n ? r.errors / r.n : 0) }));
}
/** Jobs over their goal, worst first. */
export function regressions(lines: JobLine[]) {
  return lines.filter((l) => l.status === "bad" || l.status === "watch").sort((a, b) => (b.p95 ?? 0) / b.goalMs - (a.p95 ?? 0) / a.goalMs);
}
export function errorRate(d: SpeedData) { return d.total.calls ? d.total.errors / d.total.calls : 0; }

/** The latest load test that has a capacity number. */
export function lastCapacity(runs: Run[]) { return runs.find((r) => r.capacity != null) ?? null; }
/** "Capacity used": busiest hour on live vs the latest test's capacity. null = no test yet or no live salons. */
export function capacityUsed(d: SpeedData): number | null {
  const run = lastCapacity(d.runs);
  if (!run?.capacity || !d.busiest?.salons) return null;
  return Math.round((d.busiest.salons / run.capacity) * 100);
}

export type RangeKey = "1h" | "24h" | "7d" | "30d" | "custom";
const HOURS: Record<Exclude<RangeKey, "custom">, number> = { "1h": 1, "24h": 24, "7d": 168, "30d": 720 };
/** From / to for a preset, or for custom dates (whole days, local time; last day included). */
export function rangeOf(key: RangeKey, now: Date, custom?: { from: string; to: string }): { from: Date; to: Date } {
  if (key === "custom" && custom) {
    const [a, b] = custom.from <= custom.to ? [custom.from, custom.to] : [custom.to, custom.from];
    const from = new Date(`${a}T00:00:00`), to = new Date(`${b}T00:00:00`);
    to.setDate(to.getDate() + 1);
    return { from, to };
  }
  const h = HOURS[key === "custom" ? "24h" : key];
  return { from: new Date(now.getTime() - h * 3_600_000), to: now };
}

/** Test version: believable sample (marked on the page). */
export function sampleSpeed(now = new Date()): SpeedData {
  let s = 11; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const series: Point[] = Array.from({ length: 24 }, (_, i) => {
    const p50 = Math.round(140 + r() * 60), p95 = Math.round(320 + r() * 180 + (i === 15 ? 600 : 0));
    return { t: new Date(now.getTime() - (23 - i) * 3_600_000).toISOString(), p50, p95, p99: Math.round(p95 * (1.8 + r())), n: Math.round(200 + r() * 300) };
  });
  return {
    from: new Date(now.getTime() - 86_400_000).toISOString(), to: now.toISOString(), step_min: 60,
    total: { n: 8400, p50: 150, p95: 370, p99: 820, errors: 3, calls: 8400, salons: 4 },
    series,
    jobs: [
      { fn: "book_slots", n: 120, errors: 0, p50: 40, p95: 90 }, { fn: "client_list", n: 640, errors: 0, p50: 260, p95: 610 },
      { fn: "client_profile", n: 300, errors: 0, p50: 180, p95: 420 }, { fn: "today_attention", n: 900, errors: 1, p50: 230, p95: 980 },
      { fn: "appt_list", n: 2600, errors: 0, p50: 90, p95: 240 }, { fn: "save_ticket", n: 700, errors: 2, p50: 160, p95: 380 },
      { fn: "tech_ticket", n: 410, errors: 0, p50: 110, p95: 260 }, { fn: "pin_unlock", n: 380, errors: 0, p50: 120, p95: 300 },
      { fn: "numbers_facts", n: 40, errors: 0, p50: 600, p95: 2400 }, { fn: "my_alerts", n: 1900, errors: 0, p50: 50, p95: 130 },
    ],
    salons: [
      { id: "s1", name: "Lotus Demo Nails", n: 4200, errors: 2, p95: 410 }, { id: "s2", name: "Mai Nails", n: 2100, errors: 1, p95: 360 },
      { id: "s3", name: "Cosmo Nails", n: 1500, errors: 0, p95: 300 }, { id: "s4", name: "Kim's Spa", n: 600, errors: 0, p95: 280 },
    ],
    busiest: { at: new Date(now.getTime() - 5 * 3_600_000).toISOString(), salons: 4 },
    runs: [
      { id: "r1", at: "2026-12-17T17:04:00Z", name: "Run 1 · before fixes", capacity: 33,
        summary: { p50: 250, p95: 3100, errors: 1000, screens: 199, screensWanted: 300, salons: 50, minutes: 13, note: "Booking page, Numbers and client search missed their goals." } },
    ],
  };
}

// ── Database health (Dec 17): disk, connections, growth → plain alerts ──
export type DbHealth = {
  db_bytes: number; connections: number; max_connections: number; salons: number; logins: number;
  tables: { name: string; bytes: number }[]; history: { day: string; bytes: number }[];
};
export const DISK_INCLUDED_GB = 8; // Pro plan: 8 GB per project, then $0.125/GB
const GB = 1024 ** 3;
// Supabase compute sizes by their direct connection limit (supabase.com/pricing, checked Dec 17 2026).
export const COMPUTE = [
  { name: "Micro", ram: "1 GB", conns: 60, usd: 10 }, { name: "Small", ram: "2 GB", conns: 90, usd: 15 },
  { name: "Medium", ram: "4 GB", conns: 120, usd: 60 }, { name: "Large", ram: "8 GB · 2 CPUs", conns: 160, usd: 110 },
  { name: "XL", ram: "16 GB · 4 CPUs", conns: 240, usd: 210 },
] as const;
export function computeOf(maxConnections: number) {
  return [...COMPUTE].reverse().find((c) => maxConnections >= c.conns) ?? COMPUTE[0];
}
/** Bytes added per day over the saved history (needs 2+ days 3+ days apart), else null. */
export function growthPerDay(h: DbHealth["history"]): number | null {
  if (h.length < 2) return null;
  const a = h[0], b = h[h.length - 1];
  const days = (Date.parse(b.day) - Date.parse(a.day)) / 86_400_000;
  return days >= 3 ? Math.max(0, (b.bytes - a.bytes) / days) : null;
}
export type DbAlert = { key: "disk" | "conns" | "growth"; label: string; value: string; note: string; status: Status };
export function dbAlerts(h: DbHealth): DbAlert[] {
  const diskPct = h.db_bytes / (DISK_INCLUDED_GB * GB);
  const connPct = h.max_connections ? h.connections / h.max_connections : 0;
  const g = growthPerDay(h.history);
  const daysLeft = g && g > 0 ? Math.max(0, (DISK_INCLUDED_GB * GB - h.db_bytes) / g) : null;
  const lvl = (x: number, watch: number, bad: number): Status => (x >= bad ? "bad" : x >= watch ? "watch" : "ok");
  return [
    { key: "disk", label: "Disk used", value: `${fmtBytes(h.db_bytes)} of ${DISK_INCLUDED_GB} GB`, status: lvl(diskPct, 0.75, 0.9),
      note: diskPct >= 0.9 ? "Supabase grows the disk by 50% at 90% (billed $0.125/GB) only if the spend cap is off" : `${Math.round(diskPct * 100)}% · included in Pro` },
    { key: "conns", label: "Connections", value: `${h.connections} of ${h.max_connections}`, status: lvl(connPct, 0.7, 0.85),
      note: `${computeOf(h.max_connections).name} compute · ${connPct >= 0.7 ? "next size up adds room" : "room to spare"}` },
    { key: "growth", label: "Disk full in", value: daysLeft == null ? "—" : daysLeft > 3650 ? "10+ years" : `${Math.round(daysLeft)} days`,
      status: daysLeft == null ? "wait" : daysLeft < 30 ? "bad" : daysLeft < 90 ? "watch" : "ok",
      note: g == null ? "Needs 3 days of history" : `+${fmtBytes(g * 30)} a month` },
  ];
}
export function fmtBytes(b: number) {
  return b >= GB ? `${(b / GB).toFixed(1)} GB` : b >= 1024 ** 2 ? `${Math.round(b / 1024 ** 2)} MB` : `${Math.round(b / 1024)} KB`;
}
export function sampleDbHealth(now = new Date()): DbHealth {
  const day = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString().slice(0, 10);
  return { db_bytes: 49_723_059, connections: 19, max_connections: 60, salons: 4, logins: 13,
    tables: [{ name: "audit_log", bytes: 9e6 }, { name: "tickets", bytes: 6e6 }, { name: "ticket_lines", bytes: 5e6 }],
    history: [{ day: day(30), bytes: 41_000_000 }, { day: day(0), bytes: 49_723_059 }] };
}
