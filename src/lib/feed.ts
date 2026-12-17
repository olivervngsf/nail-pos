"use client";
// Activity (Dec 15, Oliver picked C: "an activities tab like alerts… any action, all in one place"; replaces the Bell).
// One list per person from the server (`my_activity`): a tech finished, a client checked in, new / cancelled bookings,
// money, owner alerts. Same on every device; read / unread per login (`my_activity_read`). Pop-ups still leave after
// 8 s; this is where they stay. Rules below are pure + tested (feed.test.ts); the hook + the screen use them.
import { useCallback, useEffect, useRef, useState } from "react";
import { rpc, SMS_ON } from "@/lib/auth";
import { useLivePull } from "@/lib/live";

export type FeedType = "ready" | "checkin" | "booking" | "moved" | "cancel" | "paid" | "system";
export type FeedGroup = "needs" | "bookings" | "money" | "system";
export type FeedItem = {
  id: string; type: FeedType; group: FeedGroup; at: string;
  ticketId?: string; apptId?: string; number?: number; client?: string; by?: string; byMe?: boolean; tech?: string; mine?: boolean;
  cents?: number; tip?: number; open?: boolean; refunded?: boolean; start?: string; source?: string; services?: string;
  kind?: string; title?: string; body?: string;
  /** moved: where it was before (time + tech) and who moved it ("client" = the client's change link). */
  from?: string; fromTech?: string;
  /** Set by foldFeed on a paid row: when the tech finished it (the "finished" row folds into this one). */
  finishedAt?: string;
  /** checkin: the server says the visit was already dealt with (ticket opened, or the booking moved on). */
  handled?: boolean; status?: string;
  /** Set by foldFeed: one visit = one row; the steps it went through, oldest first (Booked → Here → Finished → Paid). */
  steps?: FeedStep[];
};
export type FeedStepKey = "book" | "here" | "fin" | "paid";
export type FeedStep = { k: FeedStepKey; at: string };
export type FeedFilter = "all" | FeedGroup;
export const FILTERS: FeedFilter[] = ["all", "needs", "bookings", "money", "system"];
export type FeedTone = "bad" | "watch" | "good" | "info";

/** One mark per row, never colour alone: ✕ needs a fix · ! waiting on you · ✓ done/good · • news. */
export function toneOf(x: FeedItem): FeedTone {
  if (x.type === "ready") return x.open ? "watch" : "good";
  if (x.type === "checkin") return "good";
  if (x.type === "cancel" || (x.type === "paid" && x.refunded)) return "bad";
  if (x.type === "paid") return "good";
  if (x.type === "system") return "watch";
  return "info";
}

/** Where a tap goes. Tech phone: their own pages; desk: checkout / calendar. */
export function hrefOf(x: FeedItem, tech: boolean): string | undefined {
  if (x.ticketId) return tech ? `/t/ticket/${x.ticketId}` : x.type === "ready" && x.open ? `/checkout/${x.ticketId}?pay=1&from=/activity` : `/checkout/${x.ticketId}`;
  if (x.apptId) {
    const d = x.start ? x.start.slice(0, 10) : "";
    return tech ? `/t/schedule?open=${x.apptId}` : `/calendar?view=day${d ? `&d=${d}` : ""}&appt=${x.apptId}`;
  }
  if (x.type === "system") return tech ? undefined : "/settings/notifications";
  return undefined;
}


/** One icon + colour per kind (Dec 15, Oliver: "the same check means nothing"). Same colours as the calendar:
 *  green = checked in, amber = finished / ready to pay, dark $ = paid, blue = booked, red = cancelled, orange = owner alert. */
export type FeedIcon = "here" | "fin" | "paid" | "book" | "move" | "cxl" | "warn";
export function iconOf(x: FeedItem): FeedIcon {
  switch (x.type) {
    case "checkin": return "here";
    case "ready": return x.open ? "fin" : "paid";
    case "paid": return x.refunded ? "cxl" : "paid";
    case "booking": return "book";
    case "moved": return "move";
    case "cancel": return "cxl";
    default: return "warn";
  }
}

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A check-in still waiting on someone (Dec 17, Oliver: "things in the past still show Needs me + Start"):
 *  nobody opened a ticket for it, the booking is still waiting, and it is TODAY. Yesterday's check-in is history. */
export function isOpenCheckin(x: FeedItem, now = Date.now()): boolean {
  if (x.type !== "checkin" || x.handled) return false;
  if (x.status && !["booked", "confirmed", "arrived"].includes(x.status)) return false;
  return dayKey(new Date(x.start || x.at)) === dayKey(new Date(now));
}

const STAGE: Partial<Record<FeedType, number>> = { booking: 1, checkin: 2, ready: 3, paid: 4 };
const STEP: Partial<Record<FeedType, FeedStepKey>> = { booking: "book", checkin: "here", ready: "fin", paid: "paid" };

/** One visit = ONE row (Dec 17, Oliver picked "Fix buttons + fold visits"). Rows of the same booking
 *  (booked, checked in, finished, paid) fold into the furthest one, which lists the steps. A finished ticket that got
 *  paid also folds by ticket (walk-ins have no booking). Moves + cancels stay their own news. */
export function foldFeed(list: FeedItem[]): FeedItem[] {
  // 1. finished + paid of the same ticket (works without a booking too)
  const fin = new Map<string, string>();
  for (const x of list) if (x.type === "ready" && x.ticketId) fin.set(x.ticketId, x.at);
  const paid = new Set(list.filter((x) => x.type === "paid" && x.ticketId).map((x) => x.ticketId!));
  const one = list.filter((x) => !(x.type === "ready" && x.ticketId && !x.open && paid.has(x.ticketId)))
    .map((x) => x.type === "paid" && x.ticketId && fin.has(x.ticketId) ? { ...x, finishedAt: fin.get(x.ticketId) } : x);
  // 2. every step of one booking
  const byAppt = new Map<string, FeedItem[]>();
  for (const x of list) if (x.apptId && STAGE[x.type]) byAppt.set(x.apptId, [...(byAppt.get(x.apptId) ?? []), x]);
  const keep = new Map<string, FeedItem>(); // apptId → the furthest row
  for (const [id, rows] of byAppt) {
    const top = [...rows].sort((a, b) => (STAGE[b.type]! - STAGE[a.type]!) || b.at.localeCompare(a.at))[0];
    if (rows.length > 1 || top.type !== "booking") keep.set(id, top);
  }
  return one.flatMap((x) => {
    if (!x.apptId || !STAGE[x.type]) return [x];
    const top = keep.get(x.apptId);
    if (!top) return [x];
    if (top.id !== x.id) return []; // folded into the visit's row
    const steps = new Map<FeedStepKey, string>();
    for (const r of byAppt.get(x.apptId) ?? []) { const k = STEP[r.type]!; if (!steps.has(k) || r.at < steps.get(k)!) steps.set(k, r.at); }
    if (x.finishedAt && !steps.has("fin")) steps.set("fin", x.finishedAt);
    const order: FeedStepKey[] = ["book", "here", "fin", "paid"];
    const s = order.filter((k) => steps.has(k)).map((k) => ({ k, at: steps.get(k)! }));
    return [s.length > 1 ? { ...x, steps: s } : x];
  });
}

/** The row's ONE next step, as a shortcut button (Dec 15, Oliver: "like a shortcut to quickly make paid").
 *  Desk: Charge a finished ticket, Seat a checked-in client, Receipt on a paid one. Tech: Start my client, Open. */
export type FeedAction = { key: "charge" | "seat" | "start" | "open" | "receipt"; href: string; main?: boolean };
export function actionOf(x: FeedItem, tech: boolean, now = Date.now()): FeedAction | null {
  const href = hrefOf(x, tech);
  if (!href) return null;
  if (x.type === "ready") return x.open && !tech ? { key: "charge", href, main: true } : null;
  if (x.type === "checkin") {
    if (!isOpenCheckin(x, now)) return null; // past or already started: the row just opens what happened
    return tech ? { key: "start", href, main: true } : { key: "seat", href, main: true };
  }
  if (x.type === "paid") return tech ? null : { key: "receipt", href };
  return null; // bookings, cancels, alerts: the whole row opens it, no extra button
}

/** Still waiting on someone: a finished ticket not paid yet, or a client here today nobody started.
 *  This is the ONLY thing that counts on "Needs me" and sits in the Needs you box. */
export const isOpenNeed = (x: FeedItem, now = Date.now()) => (x.type === "ready" && !!x.open) || isOpenCheckin(x, now);
/** "Needs me" = real to-dos only; past check-ins live under Bookings. */
export const inFilter = (x: FeedItem, f: FeedFilter, now = Date.now()) =>
  f === "all" || (f === "needs" ? isOpenNeed(x, now) : f === "bookings" ? x.group === f || (x.group === "needs" && x.type === "checkin") : x.group === f);
export const unreadOf = (list: FeedItem[], readAt: string | null) => list.filter((x) => !readAt || x.at > readAt).length;

/** "Today" / "Yesterday" / "Mon, Dec 14" buckets, newest first; the label is made by the screen. */
export function byDay(list: FeedItem[]): { day: string; items: FeedItem[] }[] {
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const out: { day: string; items: FeedItem[] }[] = [];
  for (const x of [...list].sort((a, b) => b.at.localeCompare(a.at))) {
    const k = key(new Date(x.at));
    const last = out[out.length - 1];
    if (last && last.day === k) last.items.push(x); else out.push({ day: k, items: [x] });
  }
  return out;
}

/** Sample day for the test copy (no sign-in): the same shapes the server sends. */
export function sampleFeed(tech: boolean, now = Date.now()): FeedItem[] {
  const at = (m: number) => new Date(now - m * 60_000).toISOString();
  const start = (m: number) => new Date(now + m * 60_000).toISOString();
  const desk: FeedItem[] = [
    { id: "s1", type: "ready", group: "needs", at: at(3), ticketId: "demo-t12", number: 12, client: "Trang", by: "Kim", cents: 5500, open: true },
    { id: "s2", type: "checkin", group: "needs", at: at(11), apptId: "demo-a1", client: "Mai", tech: "Linh", services: "Gel pedicure", start: start(4) },
    { id: "s3", type: "booking", group: "bookings", at: at(26), apptId: "demo-a2", client: "Rosa", tech: "Kim", start: start(60 * 22), source: "web" },
    { id: "s4", type: "paid", group: "money", at: at(48), ticketId: "demo-t11", apptId: "demo-a8", number: 11, client: "Thao", cents: 3800, tip: 600 },
    { id: "s9", type: "checkin", group: "bookings", at: at(95), apptId: "demo-a8", ticketId: "demo-t11", handled: true, status: "done", client: "Thao", tech: "Kim", services: "Manicure", start: at(90) },
    { id: "s10", type: "ready", group: "needs", at: at(55), ticketId: "demo-t11", apptId: "demo-a8", number: 11, client: "Thao", by: "Kim", cents: 3800, open: false },
    { id: "s11", type: "checkin", group: "needs", at: at(60 * 24 + 30), apptId: "demo-a7", client: "Ngoc", tech: "Vy", services: "Full set", start: at(60 * 24 + 25) },
    { id: "s5", type: "system", group: "system", at: at(95), kind: "discount_big", title: "Discount over 20%", body: "Ticket #10 · 25% off · OK'd by Lan" },
    { id: "s8", type: "moved", group: "bookings", at: at(40), apptId: "demo-a4", client: "Hoa", tech: "Linh", fromTech: "Kim", start: start(60 * 26), from: start(60 * 24), by: "client" },
    { id: "s6", type: "cancel", group: "bookings", at: at(60 * 20), apptId: "demo-a3", client: "Lan Tran", tech: "Vy", start: start(60 * 3) },
    { id: "s7", type: "ready", group: "needs", at: at(60 * 21), ticketId: "demo-t9", number: 9, client: "Jen", by: "Vy", cents: 4200, open: false },
  ];
  if (!tech) return desk;
  return [
    { id: "k1", type: "checkin", group: "needs", at: at(4), apptId: "demo-a1", client: "Mai", tech: "Kim", mine: true, services: "Gel pedicure", start: start(4) },
    { id: "k2", type: "booking", group: "bookings", at: at(30), apptId: "demo-a2", client: "Rosa", tech: "Kim", start: start(60 * 22), source: "web" },
    { id: "k3", type: "paid", group: "money", at: at(70), ticketId: "demo-paid-1", apptId: "demo-a9", number: 12, client: "Trang", cents: 5500, tip: 1200 },
    { id: "k4", type: "ready", group: "needs", at: at(95), ticketId: "demo-paid-1", apptId: "demo-a9", number: 12, client: "Trang", by: "Kim", byMe: true, cents: 5500, open: false },
    { id: "k7", type: "checkin", group: "bookings", at: at(150), apptId: "demo-a9", ticketId: "demo-paid-1", handled: true, status: "done", client: "Trang", tech: "Kim", mine: true, services: "Gel manicure", start: at(150) },
    { id: "k8", type: "booking", group: "bookings", at: at(60 * 26), apptId: "demo-a9", client: "Trang", tech: "Kim", start: at(150), source: "web" },
    { id: "k9", type: "checkin", group: "needs", at: at(60 * 23), apptId: "demo-a6", client: "Ngoc", tech: "Kim", mine: true, services: "Full set", start: at(60 * 23 - 5) },
    { id: "k6", type: "moved", group: "bookings", at: at(45), apptId: "demo-a4", client: "Hoa", tech: "Kim", fromTech: "Kim", start: start(60 * 26), from: start(60 * 24), by: "staff" },
    { id: "k5", type: "cancel", group: "bookings", at: at(60 * 22), apptId: "demo-a3", client: "Lan Tran", tech: "Kim", start: start(60 * 3) },
  ];
}

const DEMO_READ = "nailpos.feedRead";
/** The list + read state for this person in this salon, live (salon bell) + every 60 s. */
const READ_EVT = "nailpos:feedread";

/** Last feed per salon + side, kept while the app is open: the menu badge and Activity show at once on every tab. */
const feedMem = new Map<string, { items: FeedItem[]; readAt: string | null }>();
export function useFeed(salonId: string | null | undefined, tech: boolean) {
  const memKey = `${salonId ?? ""}|${tech ? "t" : "d"}`;
  const hit = SMS_ON && salonId ? feedMem.get(memKey) : undefined;
  const [items, setItems] = useState<FeedItem[]>(() => hit?.items ?? []);
  const [readAt, setReadAt] = useState<string | null>(() => hit?.readAt ?? null);
  const [loaded, setLoaded] = useState(!!hit);
  useEffect(() => { // salon known only after the first render: pick up the kept copy then
    const h = SMS_ON && salonId ? feedMem.get(memKey) : undefined;
    if (h) { setItems(h.items); setReadAt(h.readAt); setLoaded(true); }
  }, [memKey, salonId]);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (SMS_ON) return;
    setItems(sampleFeed(tech));
    try { setReadAt(localStorage.getItem(`${DEMO_READ}.${tech ? "t" : "d"}`)); } catch { /* blocked */ }
    setLoaded(true);
  }, [tech]);
  useLivePull(salonId, SMS_ON && !!salonId, () => {
    if (!navigator.onLine || !salonId) return;
    void rpc<{ items: FeedItem[]; readAt: string | null }>("my_activity", { p_salon: salonId }).then((r) => {
      feedMem.set(`${salonId}|${tech ? "t" : "d"}`, { items: r?.items ?? [], readAt: r?.readAt ?? null });
      if (!alive.current) return;
      setItems(r?.items ?? []); setReadAt(r?.readAt ?? null); setLoaded(true);
    }).catch(() => setLoaded(true));
  });
  useEffect(() => {
    const on = (e: Event) => setReadAt((e as CustomEvent<string>).detail);
    window.addEventListener(READ_EVT, on);
    return () => window.removeEventListener(READ_EVT, on);
  }, []);
  const markRead = useCallback(() => {
    const now = new Date().toISOString();
    setReadAt(now);
    for (const [k, v] of feedMem) if (k.startsWith(`${salonId ?? ""}|`)) feedMem.set(k, { ...v, readAt: now });
    window.dispatchEvent(new CustomEvent(READ_EVT, { detail: now })); // the menu badge clears at once
    if (!SMS_ON) { try { localStorage.setItem(`${DEMO_READ}.${tech ? "t" : "d"}`, now); } catch { /* blocked */ } return; }
    if (salonId) void rpc("my_activity_read", { p_salon: salonId }).catch(() => { /* offline: next open marks it */ });
  }, [salonId, tech]);
  return { items, readAt, unread: unreadOf(foldFeed(items), readAt), loaded, markRead }; // one visit = one new thing
}
