"use client";
// Tech app data: my bookings for a range (own only) and my earnings for a period (own only). Works offline from the
// device copy; refreshes from the server when there is internet.
import { useLivePull } from "@/lib/live";
import { useEffect, useMemo, useState } from "react";
import { rpc } from "@/lib/auth";
import { allAppts, pullAppts, pullMyAppts, putAppt, useAppts, type Appt } from "@/lib/booking/appts";
import { addDays, at, dayKey } from "@/lib/booking/grid";
import { demoPayout, isoDay, nums, type PayLine, type PayoutRow } from "@/lib/closeday";
import { demoLines, rangeDays, type EarnRange } from "@/lib/techEarnings";
import type { TechMe } from "./tech";
import { DEMO_DESK } from "@/lib/desk";
import type { MyClient, MyClientSvc } from "@/lib/booking/myClients";
import { markMine } from "@/lib/booking/techNews";

/** The time now, ticking every `everyMs` (screens that show "in 12 min" / timers). */
export function useNow(everyMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), everyMs); return () => clearInterval(i); }, [everyMs]);
  return now;
}

/** One line handed from the Book steps back to My calendar (sessionStorage): {text, undo?: new booking id}. */
export const SAY_KEY = "nailpos.techSay";
export function sayOnCalendar(text: string, undo?: string) {
  try { sessionStorage.setItem(SAY_KEY, JSON.stringify({ text, undo })); } catch { /* private mode */ }
}

/** Undo a booking I just made (staff_unbook, own + just made only). Test copy = cancel the device copy. */
export async function undoTechBooking(me: TechMe | null, id: string) {
  if (me?.live) {
    await rpc("staff_unbook", { p_id: id });
    const d = new Date();
    await pullAppts(me.salonId, at(dayKey(d), 0), at(dayKey(addDays(d, 14)), 0)).catch(() => {});
    return;
  }
  const a = allAppts().find((x) => x.id === id);
  if (a) putAppt({ ...a, status: "canceled" });
}

/** My bookings from `fromDay` for `days` days (YYYY-MM-DD), newest server copy merged in. */
/** `withGone` keeps cancelled / no-show rows (the alerts need them to say "cancelled"); screens leave it off. */
export function useMyAppts(me: TechMe | null, fromDay: string, days: number, withGone = false) {
  const from = useMemo(() => at(fromDay, 0), [fromDay]);
  const to = useMemo(() => at(dayKey(addDays(new Date(`${fromDay}T12:00:00`), days)), 0), [fromDay, days]);
  const all = useAppts(me?.salonId ?? "", from, to);
  // Live: the desk moving, changing or charging one of my bookings reaches the phone within a second.
  useLivePull(me?.salonId, !!me?.live, () => { if (me) void pullMyAppts(me.salonId, from, to, me.id).catch(() => { /* offline: device copy */ }); },
    ["appointments", "tickets", "payments"]);
  return useMemo(() => all.filter((a) => a.staffId === me?.id && (withGone || !["canceled", "no_show", "walked_out"].includes(a.status))), [all, me, withGone]);
}

/** My own money for any dates (Dec 14, tech phone 5/5). Test copy = the sample slip scaled to the days picked. */
/** Last answer per person + dates, kept while the app is open: going back to a tab shows it at once, then refreshes. */
const earnMem = new Map<string, PayoutRow | null>();
export function useMyEarnings(me: TechMe | null, r: EarnRange) {
  const { from, to } = r;
  const key = me?.live ? `${me.salonId}|${me.id}|${from}|${to}` : "";
  const [row, setRow] = useState<PayoutRow | null | undefined>(() => (key && earnMem.has(key) ? earnMem.get(key) : undefined));
  useEffect(() => {
    if (!me) return;
    if (!me.live) {
      const base = demoPayout()[0];
      const days = Math.min(6, rangeDays({ from, to }));
      const lines = demoLines(base.lines ?? [], { from, to });
      const sum = (f: (l: PayLine) => number) => lines.reduce((x, l) => x + f(l), 0);
      const services = sum((l) => l.services_cents), card = sum((l) => l.tip_card_cents), cash = sum((l) => l.tip_cash_cents);
      const pay = Math.round(services * (base.commission_pct ?? 50) / 100), total = pay + card + cash;
      const check = Math.round(total * base.check_pct / 100);
      setRow({ ...base, name: me.name, tickets: lines.length, services_cents: services, pay_cents: pay, tips_card_cents: card, tips_cash_cents: cash,
        tip_fee_cents: 0, total_cents: total, check_cents: check, cash_cents: total - check, minutes: base.minutes * days, lines });
      return;
    }
    const k = `${me.salonId}|${me.id}|${from}|${to}`;
    setRow(earnMem.has(k) ? earnMem.get(k) : undefined); // known dates: show the last answer, no blank box
    let off = false;
    void rpc<PayoutRow | null>("my_earnings", { p_salon: me.salonId, p_from: from, p_to: to })
      .then((x) => { const v = x ? nums(x) : null; earnMem.set(k, v); if (!off) setRow(v); })
      .catch(() => { if (!off) setRow((v) => (v === undefined ? null : v)); });
    return () => { off = true; };
  }, [me, from, to]);
  return row;
}

export const svcNames = (a: Appt) => a.services.map((s) => s.name).join(" + ");
export const svcCents = (a: Appt) => a.services.reduce((x, s) => x + s.cents, 0);
export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** The client sat down: the tech taps Start on their own booking (Dec 13, Oliver). Opens the ticket with the booked
 * services (`tech_start`: the desk sees it started, by whom and when; logged) and returns its id for the ticket page.
 * Test copy: the booking moves to "in the chair" on this device and the sample ticket shows its services. */
export async function startAppt(me: TechMe, a: Appt): Promise<string> {
  const ticket = crypto.randomUUID();
  markMine(a.id); // Start moves the booking to now: my own tap, never "moved" news on this phone
  if (!me.live) {
    const id = a.ticketId || `demo-start-${a.id}`;
    try { sessionStorage.setItem(`nailpos.demoStart.${id}`, JSON.stringify({ client: a.client?.name ?? "", services: a.services })); } catch { /* private mode */ }
    putAppt({ ...a, status: "arrived", arrivedAt: a.arrivedAt ?? new Date().toISOString(), ticketId: id });
    return id;
  }
  const r = await rpc<{ ok: boolean; ticket?: string; reason?: string }>("tech_start", { p_appt: a.id, p_ticket: ticket });
  if (!r.ok || !r.ticket) throw new Error(r.reason ?? "not allowed");
  return r.ticket;
}

/** Start shows on my own booking for today that isn't started yet. */
export const canStart = (a: Appt) => !a.ticketId && ["booked", "confirmed", "arrived"].includes(a.status) && dayKey(new Date(a.start)) === isoDay();

/* ---------- My clients (PR 4): only the clients I did or booked, phone as ••last 4 ---------- */
const svcByName = (name: string): MyClientSvc => {
  const s = DEMO_DESK.services.find((x) => x.name === name) ?? DEMO_DESK.services[0];
  return { serviceId: s.id, name: s.name, minutes: s.minutes, cents: s.cents };
};
/** Test copy: Kim's past clients around today + whoever she has booked on this device. */
function demoClients(meId: string): MyClient[] {
  const day = (n: number, h = 14, m = 0) => { const d = addDays(new Date(), -n); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const past: MyClient[] = [
    { id: "demo-c-0142", name: "Lan Tran", phone: "••0142", care: true, visits: 6, lastAt: day(19, 9, 30), nextAt: null, gapDays: 21, last: [svcByName("Gel color manicure")] },
    { id: "demo-c-0188", name: "Hoa Nguyen", phone: "••0188", visits: 4, lastAt: day(33, 13), nextAt: null, gapDays: 28, last: [svcByName("Regular spa pedicure"), svcByName("Gel color change - hands")] },
    { id: "demo-c-0121", name: "Rosa Diaz", phone: "••0121", visits: 3, lastAt: day(16, 11, 30), nextAt: null, gapDays: 14, last: [svcByName("Acrylic fill-in")] },
    { id: "demo-c-0170", name: "Mai Pham", phone: "••0170", visits: 1, lastAt: day(40, 11), nextAt: null, gapDays: null, last: [svcByName("Acrylic full set")] },
    { id: "demo-c-0193", name: "Kelly Tran", phone: "••0193", visits: 5, lastAt: day(6, 16), nextAt: null, gapDays: 21, last: [svcByName("Gel color manicure"), svcByName("French tip")] },
    { id: "demo-c-0115", name: "Jenny Vo", phone: "••0115", visits: 2, lastAt: day(2, 10), nextAt: null, gapDays: 30, last: [svcByName("Dipping powder - no tips")] },
  ];
  const now = Date.now();
  const byId = new Map(past.map((c) => [c.id, c]));
  for (const a of allAppts()) {
    if (a.staffId !== meId || !a.client?.name || new Date(a.start).getTime() <= now || !["booked", "confirmed", "arrived"].includes(a.status)) continue;
    const id = a.client.id || `demo-c-${(a.client.phone || a.client.name).replace(/\D/g, "").slice(-4) || a.client.name}`;
    const c = byId.get(id) ?? { id, name: a.client.name, phone: a.client.phone ? `••${a.client.phone.replace(/\D/g, "").slice(-4)}` : "", visits: 0, lastAt: null, nextAt: null, gapDays: null, last: [] };
    if (!c.nextAt || a.start < c.nextAt) c.nextAt = a.start;
    byId.set(id, c);
  }
  return [...byId.values()].sort((a, b) => (b.lastAt ?? b.nextAt ?? "").localeCompare(a.lastAt ?? a.nextAt ?? ""));
}

/** My clients, searched by name / last 4 / #number. Live = `my_clients`; the last good list is kept for offline. */
export function useMyClients(me: TechMe | null, q: string) {
  const [list, setList] = useState<MyClient[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [tick, setTick] = useState(0);
  useLivePull(me?.salonId, !!me?.live, () => setTick((x) => x + 1), ["tickets", "appointments"]);
  useEffect(() => {
    if (!me) return;
    if (!me.live) {
      const s = q.trim().toLowerCase(), digits = q.replace(/\D/g, "");
      const all = demoClients(me.id);
      setList(!s ? all : all.filter((c) => c.name.toLowerCase().includes(s) || (digits.length === 4 && c.phone.endsWith(digits)) || (s.startsWith("#") && String(c.number) === s.slice(1))));
      return;
    }
    const key = `nailpos.myClients.${me.salonId}`;
    // No search yet: the device copy first (the tab opens at once), the server's answer replaces it.
    if (!q.trim()) try { const c = localStorage.getItem(key); if (c) setList((x) => x ?? JSON.parse(c)); } catch { /* blocked */ }
    let gone = false;
    const t = setTimeout(() => {
      rpc<MyClient[]>("my_clients", { p_salon: me.salonId, p_q: q.trim() })
        .then((r) => { if (gone) return; setList(r); setOffline(false); if (!q.trim()) try { localStorage.setItem(key, JSON.stringify(r)); } catch { /* full */ } })
        .catch(() => { if (gone) return; setOffline(true); try { setList((x) => x ?? JSON.parse(localStorage.getItem(key) || "[]")); } catch { setList([]); } });
    }, q ? 250 : 0);
    return () => { gone = true; clearTimeout(t); };
  }, [me, q, tick]);
  return { list, offline };
}
