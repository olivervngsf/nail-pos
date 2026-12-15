// Clients table (design "Twenty CRM ideas" frame A, Dec 13): views, narrowing chips, sort, columns and the footer
// sums, worked out on the device from the rows the server already sent. Pure helpers (tested in clientsView.test.ts).
import type { ClientFilter, ClientRow } from "@/lib/clients";

export type View = "all" | "regular" | "lost" | "bday" | "nophone";
export const VIEWS: View[] = ["all", "regular", "lost", "bday", "nophone"];
/** The server filter behind a view ("No phone" = everyone, then narrowed here). */
export const serverFilter = (v: View): ClientFilter => (v === "nophone" ? "all" : v);

export type SortKey = "last" | "name" | "visits" | "spent";
export const SORTS: SortKey[] = ["last", "name", "visits", "spent"];
export type Sort = { key: SortKey; desc: boolean };
export const DEFAULT_SORT: Sort = { key: "last", desc: true };

export type Col = "no" | "phone" | "last" | "tech" | "visits" | "spent" | "care" | "status";
export const COLS: Col[] = ["no", "phone", "last", "tech", "visits", "spent", "care", "status"];

/** Narrowing chips. `from`/`to` = last visit between these days (any days, back or forward); `spentOver` in cents. */
export type Narrow = { from?: string; to?: string; tech?: string; spentOver?: number };
export const SPENT_STEPS = [10000, 30000, 50000, 100000];

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : null);

export function narrow(rows: ClientRow[], view: View, n: Narrow): ClientRow[] {
  return rows.filter((r) => {
    if (view === "nophone" && r.phone) return false;
    if (n.from || n.to) {
      const d = day(r.last_visit);
      if (!d) return false;
      if (n.from && d < n.from) return false;
      if (n.to && d > n.to) return false;
    }
    if (n.tech && r.usual_staff !== n.tech) return false;
    if (n.spentOver != null && (r.spent ?? 0) <= n.spentOver) return false;
    return true;
  });
}

/** Sorted copy. Empty values (no visit yet) always go last, whichever way. Ties = name. */
export function sortRows(rows: ClientRow[], s: Sort): ClientRow[] {
  const val = (r: ClientRow): string | number | null =>
    s.key === "name" ? (r.name || "").toLowerCase() || null : s.key === "last" ? day(r.last_visit) : s.key === "visits" ? r.visits : r.spent ?? 0;
  return [...rows].sort((a, b) => {
    const x = val(a), y = val(b);
    if (x === null && y !== null) return 1;
    if (y === null && x !== null) return -1;
    if (x !== null && y !== null && x !== y) return (x < y ? -1 : 1) * (s.desc ? -1 : 1);
    return (a.name || "").localeCompare(b.name || "");
  });
}

/** Footer: how many, average visits (whole), total spent (cents). */
export function summary(rows: ClientRow[]) {
  const visits = rows.reduce((a, r) => a + r.visits, 0);
  return { count: rows.length, avgVisits: rows.length ? Math.round(visits / rows.length) : 0, spent: rows.reduce((a, r) => a + (r.spent ?? 0), 0) };
}

/** Technicians that show up as someone's usual tech, A–Z (the "Usual tech" chip's list). */
export const techsOf = (rows: ClientRow[]) => [...new Set(rows.map((r) => r.usual_staff).filter((x): x is string => !!x))].sort();

/** One status per row: slipping (lost regular) first, then no phone, regular, new. */
export type Status = { kind: "slipping"; days: number } | { kind: "nophone" } | { kind: "regular" } | { kind: "new" } | null;
export function statusOf(r: ClientRow, now = new Date()): Status {
  if (r.tag === "lost") return { kind: "slipping", days: r.last_visit ? Math.max(0, Math.floor((now.getTime() - new Date(r.last_visit).getTime()) / 86400000)) : 0 };
  if (!r.phone) return { kind: "nophone" };
  if (r.tag === "regular") return { kind: "regular" };
  if (r.tag === "new") return { kind: "new" };
  return null;
}

/** Whole days since a visit in the device's own calendar (0 = today, 1 = yesterday), null = never. */
export function daysAgo(iso: string | null, now = new Date()): number | null {
  if (!iso) return null;
  const a = new Date(iso), b = now;
  const d0 = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()), d1 = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((d1 - d0) / 86400000);
}

/** Saved on this device: shown columns + sort. Unknown values fall back to the defaults. */
export function readCols(s: string | null): Col[] {
  try { const v = JSON.parse(s ?? "null"); if (Array.isArray(v)) { const ok = COLS.filter((c) => v.includes(c)); if (ok.length) return ok; } } catch { /* default */ }
  return COLS;
}
export function readSort(s: string | null): Sort {
  try { const v = JSON.parse(s ?? "null"); if (v && SORTS.includes(v.key)) return { key: v.key, desc: !!v.desc }; } catch { /* default */ }
  return DEFAULT_SORT;
}
