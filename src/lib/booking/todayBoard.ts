// Today as a board (design "Twenty CRM ideas" frame C, Dec 3): today's clients in 5 columns.
// Booked → Here, waiting → In chair → To bill → Paid. Pure + tested (todayBoard.test.ts); the screen is TodayBoard.tsx.
// One rule with the calendar: a client is "In chair" until the booked end; time up = ready for the bill (To bill).
import type { Appt } from "./appts";
import { isBlocked } from "./appts";
import { dayKey } from "./grid";
import { isHere, isWaiting } from "./turns";
import { totals, type Ticket } from "@/lib/checkout/ticket";

export const STAGES = ["booked", "here", "chair", "bill", "paid"] as const;
export type Stage = (typeof STAGES)[number];

export type BoardCard = {
  /** appt id, else ticket id */
  id: string;
  stage: Stage;
  appt?: Appt;
  ticket?: Ticket;
  name: string;
  /** Techs on it (booking's tech, else the ticket lines' techs). */
  staffIds: string[];
  services: string[];
  /** Before tip (booked, here, chair, bill); paid = what the client paid incl. tip. */
  cents: number;
  tipCents: number;
  /** Sort key: booked time, arrival, or paid time (ms). */
  at: number;
  walkIn: boolean;
  /** chair: minutes left + 0–100 done. bill: minutes since time up (0 = ended early / no booking). here: minutes waiting. */
  minsLeft?: number; pct?: number; overMin?: number; waitMin?: number;
  /** bill: the tech tapped Finish (who + when) = ready to pay. */
  finishedBy?: string; finishedAt?: string;
};
export type Board = Record<Stage, BoardCard[]>;

const WALK = new Set(["kiosk", "walk_in"]);
const ms = (iso: string) => new Date(iso).getTime();
const minsBetween = (a: number, b: number) => Math.max(0, Math.round((b - a) / 60_000));

/** Build the 5 columns for one day. `tickets` may hold other days: only ones opened on `day` count. */
export function todayBoard(appts: Appt[], tickets: Ticket[], day: string, now: number): Board {
  const out: Board = { booked: [], here: [], chair: [], bill: [], paid: [] };
  const byId = new Map(tickets.map((t) => [t.id, t]));
  const used = new Set<string>();
  for (const a of appts) {
    if (isBlocked(a) || a.status === "canceled" || a.status === "no_show" || a.status === "walked_out") continue;
    const onDay = dayKey(new Date(a.arrivedAt || a.start)) === day || dayKey(new Date(a.start)) === day;
    if (!onDay) continue;
    const tk = a.ticketId ? byId.get(a.ticketId) : undefined;
    if (a.ticketId) used.add(a.ticketId);
    // Paid (or refunded) = the ticket's card; it shows in Paid below.
    if (tk && tk.status !== "open") continue;
    if (!tk && a.ticketStatus && a.ticketStatus !== "open") continue;
    const base: BoardCard = {
      id: a.id, stage: "booked", appt: a, ticket: tk, name: a.client?.name || "", walkIn: WALK.has(a.source),
      staffIds: a.staffId ? [a.staffId] : [...new Set((tk?.lines ?? []).map((l) => l.staffId).filter(Boolean) as string[])],
      services: tk?.lines.length ? tk.lines.map((l) => l.name) : a.services.map((s) => s.name),
      cents: tk?.lines.length ? totals(tk).due : a.services.reduce((x, s) => x + s.cents, 0), tipCents: 0, at: ms(a.start),
    };
    if (isWaiting(a) || isHere(a)) {
      out.here.push({ ...base, stage: "here", at: ms(a.arrivedAt || a.start), waitMin: minsBetween(ms(a.arrivedAt || a.start), now) });
    } else if (a.status === "arrived" || a.status === "done") {
      const st = ms(a.start), en = ms(a.end);
      // The tech tapped Finish (tech_ready) = ready to pay now, even before the booked end (Dec 14).
      const fin = a.status === "arrived" ? (tk ? tk.readyAt : a.readyAt) : null;
      if (fin) out.bill.push({ ...base, stage: "bill", at: ms(fin), finishedBy: (tk ? tk.readyBy : a.readyBy) || "", finishedAt: fin });
      else if (a.status === "arrived" && en > now) {
        out.chair.push({ ...base, stage: "chair", minsLeft: Math.max(1, Math.ceil((en - now) / 60_000)), pct: Math.min(100, Math.max(0, Math.round(((now - st) / Math.max(1, en - st)) * 100))) });
      } else out.bill.push({ ...base, stage: "bill", at: en, overMin: minsBetween(en, now) });
    } else out.booked.push(base);
  }
  // Tickets with no booking (opened at Checkout) and every paid / refunded ticket of the day.
  for (const t of tickets) {
    if (dayKey(new Date(t.createdAt)) !== day) continue;
    if (t.status === "open") {
      if (used.has(t.id)) continue;
      out.bill.push(t.readyAt ? { ...ticketCard(t, "bill", 0), finishedBy: t.readyBy || "", finishedAt: t.readyAt } : ticketCard(t, "bill", 0));
      continue;
    }
    out.paid.push(ticketCard(t, "paid", 0));
  }
  out.booked.sort((a, b) => a.at - b.at);
  out.here.sort((a, b) => a.at - b.at);              // longest wait first
  out.chair.sort((a, b) => (a.minsLeft ?? 0) - (b.minsLeft ?? 0));
  out.bill.sort((a, b) => Number(!!b.finishedAt) - Number(!!a.finishedAt) || a.at - b.at); // finished by the tech first
  out.paid.sort((a, b) => b.at - a.at);               // newest paid first
  return out;
}

function ticketCard(t: Ticket, stage: Stage, overMin: number): BoardCard {
  const tt = totals(t);
  const paid = stage === "paid";
  return {
    id: t.id, stage, ticket: t, name: t.client?.name || "", walkIn: false,
    staffIds: [...new Set(t.lines.map((l) => l.staffId).filter(Boolean) as string[])],
    services: t.lines.map((l) => l.name), cents: paid ? tt.total : tt.due, tipCents: tt.tip,
    at: ms(paid ? t.payment?.at ?? t.createdAt : t.createdAt), overMin,
  };
}

/** Only these moves exist (each one = the same step the calendar / checkout does). Paid is never a drag target:
 *  To bill → Paid opens the charge screen. */
const MOVES: Record<Stage, Stage[]> = { booked: ["here", "chair"], here: ["chair"], chair: ["bill"], bill: ["paid"], paid: [] };
export const canMove = (c: BoardCard, to: Stage) => MOVES[c.stage].includes(to)
  // A ticket opened at Checkout has no booking to check in or seat; Charge is its only step.
  && (!!c.appt || to === "paid");
/** The one next step on a card (button on touch / phone, same as dragging one column right). */
export const nextStage = (c: BoardCard): Stage | null => (c.stage === "booked" ? "here" : c.stage === "paid" ? null : MOVES[c.stage].find((s) => canMove(c, s)) ?? null);

export const colCents = (list: BoardCard[]) => list.reduce((a, c) => a + c.cents, 0);
export const forStaff = (list: BoardCard[], staffId: string | null) => (staffId ? list.filter((c) => c.staffIds.includes(staffId)) : list);
