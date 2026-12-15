/* Tech phone 4/5 · My clients + Rebook (Dec 14, Oliver). Pure rules, tested in myClients.test.ts.
   A tech's own clients (from `my_clients`): who is due back, and when to rebook them. */
import { addDays, dayKey } from "./grid";

export type MyClientSvc = { serviceId?: string; name: string; minutes: number; cents: number };
export type MyClient = {
  id: string; name: string; number?: number; phone: string; care?: boolean;
  visits: number; lastAt: string | null; nextAt: string | null; gapDays: number | null; last: MyClientSvc[];
};

/** No history of their own rhythm yet (1 visit) = the usual nail rhythm. */
export const DEFAULT_GAP = 21;
const DAY = 86400000;

/** Their own gap when they have one (2+ visits), kept between 1 and 12 weeks. */
export const gapOf = (c: Pick<MyClient, "gapDays">) => Math.min(84, Math.max(7, c.gapDays ?? DEFAULT_GAP));

/** When they'd usually be back (null = never came, only booked). */
export function dueAt(c: Pick<MyClient, "lastAt" | "gapDays">): Date | null {
  return c.lastAt ? new Date(new Date(c.lastAt).getTime() + gapOf(c) * DAY) : null;
}

/** Due back = their usual time is within the next 7 days or already passed, and no booking with me yet. */
export function isDue(c: MyClient, now = new Date()): boolean {
  const d = dueAt(c);
  return !!d && !c.nextAt && d.getTime() <= now.getTime() + 7 * DAY;
}

/** Days past their usual time (0 = not late yet). */
export const lateDays = (c: MyClient, now = new Date()) => {
  const d = dueAt(c);
  return d ? Math.max(0, Math.floor((now.getTime() - d.getTime()) / DAY)) : 0;
};

/** The list on My clients: Due back first (longest overdue first), then everyone else newest visit first. */
export function splitClients(list: MyClient[], now = new Date()) {
  const due = list.filter((c) => isDue(c, now)).sort((a, b) => (dueAt(a)!.getTime() - dueAt(b)!.getTime()));
  const ids = new Set(due.map((c) => c.id));
  return { due, recent: list.filter((c) => !ids.has(c.id)) };
}

/** Rebook suggestion: same weekday + time as their last visit, after their usual gap, never before tomorrow.
 *  `from` = the visit to count from (the last one, or today's ticket). Minutes snap to 15. */
export function rebookPlan(from: Date, gapDays: number, now = new Date()): { day: string; minute: number } {
  let d = addDays(from, Math.round(gapDays / 7) * 7 || 7);
  const tomorrow = addDays(now, 1); tomorrow.setHours(0, 0, 0, 0);
  while (d.getTime() < tomorrow.getTime()) d = addDays(d, 7);
  const minute = Math.round((from.getHours() * 60 + from.getMinutes()) / 15) * 15;
  return { day: dayKey(d), minute };
}

/** /t/book link that opens on the time step with this client + these services (+ the suggested day/time). */
export function rebookHref(c: { id: string; name: string }, svc: MyClientSvc[], plan: { day: string; minute: number }) {
  const q = new URLSearchParams({ client: c.id, name: c.name, d: plan.day, m: String(plan.minute) });
  const ids = svc.map((s) => s.serviceId).filter(Boolean) as string[];
  if (ids.length) q.set("svc", ids.join(","));
  return `/t/book?${q.toString()}`;
}
