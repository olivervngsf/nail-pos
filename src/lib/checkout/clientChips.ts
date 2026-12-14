// Ticket client = pick, don't type (design laws: recognition over recall).
// Today's booked clients who have no ticket yet, as tap chips on a fresh ticket.
import type { Appt } from "@/lib/booking/appts";

export type ClientChip = { key: string; name: string; phone: string; here: boolean; at: string };

const OPEN = new Set(["arrived", "booked", "confirmed"]);

/** Checked-in clients first, then by how close the booking is to now. Max `max`, one per person. */
export function todayClients(appts: Appt[], now: Date, max = 5): ClientChip[] {
  const t = now.getTime();
  const seen = new Set<string>();
  return appts
    .filter((a) => OPEN.has(a.status) && !a.ticketId && a.client?.name)
    .map((a) => ({ a, here: a.status === "arrived" || !!a.arrivedAt, gap: Math.abs(new Date(a.start).getTime() - t) }))
    .sort((x, y) => Number(y.here) - Number(x.here) || x.gap - y.gap)
    .filter(({ a }) => { const k = a.client!.phone || a.client!.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, max)
    .map(({ a, here }) => ({ key: a.id, name: a.client!.name, phone: a.client!.phone, here, at: a.start }));
}
