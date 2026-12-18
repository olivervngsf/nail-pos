// Where a booking is right now (Dec 18, moved out of the calendar so the desk drawer and the tech phone read ONE rule).
// This device's ticket copy wins when it has one (the desk may know more than the booking row), else the server's row.
import { getTicket } from "@/lib/checkout/store";
import { totals } from "@/lib/checkout/ticket";
import type { Appt } from "@/lib/booking/appts";
import { isHere } from "@/lib/booking/turns";

/** What the calendar shows: a checked-in ticket that's paid = done. */
export function statusOf(a: Appt): Appt["status"] {
  if (a.status === "arrived" && a.ticketId && (getTicket(a.ticketId)?.status === "paid" || a.ticketStatus === "paid")) return "done";
  return a.status;
}

/** The tech tapped Finish (tech_ready) on this booking's open ticket = ready to pay. */
export function finishedOf(a: Appt): { at: string; by: string } | null {
  if (a.status !== "arrived" || !a.ticketId) return null;
  const tk = getTicket(a.ticketId);
  if (tk && tk.status !== "open") return null;
  if (!tk && a.ticketStatus && a.ticketStatus !== "open") return null;
  const at = tk ? tk.readyAt : a.readyAt;
  return at ? { at, by: (tk ? tk.readyBy : a.readyBy) || "" } : null;
}

/** What the client owes before tip: the ticket if this device has it, else the booked services. */
export function dueOf(a: Appt): number {
  const tk = a.ticketId ? getTicket(a.ticketId) : undefined;
  return tk && tk.lines.length ? totals(tk).toPay : a.services.reduce((x, s) => x + s.cents, 0);
}

export const STAGES = ["booked", "confirmed", "here", "chair", "ready", "paid"] as const;

/** One stage for the Booked → Paid line: index into STAGES, -1 = off the line (canceled, no-show, walked out). */
export function stageOf(a: Appt): number {
  const st = statusOf(a);
  if (st === "done") return 5;
  if (finishedOf(a)) return 4;
  if (st === "arrived") return 3;
  if (isHere(a)) return 2;
  return st === "confirmed" ? 1 : st === "booked" ? 0 : -1;
}
