"use client";
// Check-in alerts (Dec 13, Oliver; meeting Dec 12: in the app first, texts later as a paid upgrade).
// The desk taps "Client is here" or the client checks in at the kiosk → the database tells the booked tech (and anyone
// who asked for "any client"), migration 20270210000001_checkin_alerts. Three layers decide who gets one:
// role default → the salon's pick per role (Settings → Notifications) → the person's own pick (Settings → My alerts).
// Texting the tech is shown to the owner with its price but never sent yet.
// Test copy: alerts come from this device's bookings (a booking with "Client is here" for this tech), seen = device list.
import { useEffect, useRef, useState } from "react";
import { SMS_ON, myMemberships, rpc } from "@/lib/auth";
import { useLivePull } from "@/lib/live";
import { useAppts, type Appt } from "@/lib/booking/appts";
import { isHere } from "@/lib/booking/turns";
import { DEMO_DESK } from "@/lib/desk";

export * from "./checkinPrefs";
import { prefsFor, emptyCheckin, type AlertPrefs, type CheckinSettings } from "./checkinPrefs";

export type StaffAlert = {
  id: string; salonId: string; apptId: string; kind: "checkin_mine" | "checkin_any";
  techName: string; clientName: string; services: string; startAt: string | null; at: string; seenAt: string | null;
  sound: boolean; buzz: boolean;
};
type Row = { id: string; salon_id: string; appt_id: string; kind: StaffAlert["kind"]; tech_name: string; client_name: string; services: string;
  start_at: string | null; at: string; seen_at: string | null; sound: boolean; buzz: boolean };
const fromRow = (r: Row): StaffAlert => ({ id: r.id, salonId: r.salon_id, apptId: r.appt_id, kind: r.kind, techName: r.tech_name, clientName: r.client_name,
  services: r.services, startAt: r.start_at, at: r.at, seenAt: r.seen_at, sound: r.sound, buzz: r.buzz });

/* ---------- test copy ---------- */
const SEEN = "nailpos.alertsSeen";
const PREFS = "nailpos.alertPrefs";
const SALON = "nailpos.checkinSettings";
const readJson = <T,>(k: string, d: T): T => { try { const r = localStorage.getItem(k); return r ? (JSON.parse(r) as T) : d; } catch { return d; } };
const writeJson = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } window.dispatchEvent(new Event("nailpos:alerts")); };
export const demoSeen = (): string[] => readJson<string[]>(SEEN, []);
export const demoPrefs = (): Partial<AlertPrefs> => readJson<Partial<AlertPrefs>>(PREFS, {});
export const saveDemoPrefs = (p: Partial<AlertPrefs>) => writeJson(PREFS, p);
export const demoCheckin = (): CheckinSettings => ({ ...emptyCheckin(), ...readJson<Partial<CheckinSettings>>(SALON, {}) });
export const saveDemoCheckin = (s: CheckinSettings) => writeJson(SALON, s);

/** Test copy: a waiting, checked-in booking for this tech = an alert. id = booking id. */
export function demoAlerts(staffId: string, appts: Appt[]): StaffAlert[] {
  const seen = new Set(demoSeen());
  const p = prefsFor(demoCheckin(), "tech", demoPrefs());
  if (!p.mine) return [];
  return appts.filter((a) => a.staffId === staffId && isHere(a)).map((a) => ({
    id: a.id, salonId: a.salonId, apptId: a.id, kind: "checkin_mine" as const, techName: DEMO_DESK.staff.find((s) => s.id === staffId)?.name ?? "",
    clientName: a.client?.name ?? "", services: a.services.map((s) => s.name).join(" + "), startAt: a.start, at: a.arrivedAt!,
    seenAt: seen.has(a.id) ? a.arrivedAt! : null, sound: p.sound, buzz: p.buzz,
  })).sort((a, b) => b.at.localeCompare(a.at));
}

/** Short "ding" made on the device (no file to load, works offline). */
export function ding() {
  try {
    const C = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    const ctx = new C(); const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(880, ctx.currentTime); o.frequency.setValueAtTime(1320, ctx.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.5);
  } catch { /* no sound on this device */ }
}

// Speed (Dec 17, Oliver: "the tech waited a few seconds for the check-in alert"): before, phones asked every 15 s, so an
// alert could land up to 15 s late. Now they listen to the salon's live bell (src/lib/live.ts): the check-in saves the
// booking + the alert row in one go, the bell rings for both, and the phone pulls my_alerts at once (~0.5 s). The timer
// stays only as a safety net (60 s with the bell, 5 s without).
let mySalons: string[] | null = null;
const salonsFor = async (): Promise<string[]> => {
  if (mySalons) return mySalons;
  const ms = await myMemberships();
  mySalons = Array.from(new Set(ms.filter((m) => m.membership_id && !m.support_until).map((m) => m.salon_id)));
  return mySalons;
};
const dayRange = () => { const d = new Date(); d.setHours(0, 0, 0, 0); const e = new Date(d); e.setDate(e.getDate() + 1); return [d.toISOString(), e.toISOString()] as const; };

/** My check-in alerts on this device: pulled the moment the salon's live bell rings (and when the screen comes back), rings + buzzes
 *  once for each new one (if I said so), and `seen()` marks them "Got it". `staffId` = who I am in the test copy. */
export function useMyAlerts(staffId: string | null, enabled = true) {
  const [list, setList] = useState<StaffAlert[]>([]);
  const known = useRef<Set<string> | null>(null);
  const [from, to] = dayRange();
  const appts = useAppts(SMS_ON ? "" : DEMO_DESK.salonId, from, to);
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((x) => x + 1); window.addEventListener("nailpos:alerts", f); return () => window.removeEventListener("nailpos:alerts", f); }, []);

  useEffect(() => {
    if (!enabled || SMS_ON || !staffId) return;
    setList(demoAlerts(staffId, appts));
  }, [enabled, staffId, appts, tick]);

  const [salons, setSalons] = useState<string[]>(mySalons ?? []);
  useEffect(() => {
    if (!enabled || !SMS_ON) return;
    let dead = false;
    void salonsFor().then((ids) => { if (!dead) setSalons(ids); }).catch(() => { /* offline: the bell waits, the timer still pulls */ });
    return () => { dead = true; };
  }, [enabled]);
  const live = enabled && SMS_ON;
  const pull = () => {
    void rpc<Row[]>("my_alerts").then((r) => setList((r ?? []).map(fromRow))).catch(() => { /* offline: keep what we have */ });
  };
  useLivePull(salons, live && salons.length > 0, pull, ["appointments", "staff_alerts"]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (live && salons.length && tick) pull(); }, [tick]);
  // Before the salon list is known (first open, offline): one pull now + the old 15 s timer, so nothing is ever missed.
  useEffect(() => {
    if (!live || salons.length) return;
    const run = () => { if (document.visibilityState !== "hidden") pull(); };
    run();
    const i = setInterval(run, 15000);
    return () => clearInterval(i);
  }, [live, salons.length, tick]);

  // Ring + buzz only for alerts that are new since this screen opened (never for the ones already there).
  useEffect(() => {
    const unseen = list.filter((a) => !a.seenAt);
    if (known.current === null) { known.current = new Set(list.map((a) => a.id)); return; }
    const fresh = unseen.filter((a) => !known.current!.has(a.id));
    list.forEach((a) => known.current!.add(a.id));
    if (!fresh.length) return;
    if (fresh.some((a) => a.sound)) ding();
    if (fresh.some((a) => a.buzz) && "vibrate" in navigator) navigator.vibrate?.([120, 80, 120]);
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState === "hidden") {
      const a = fresh[0];
      try { new Notification(`${a.clientName || "Walk-in"} checked in`, { body: a.services, tag: `checkin-${a.apptId}` }); } catch { /* */ }
    }
  }, [list]);

  const seen = async (ids: string[]) => {
    if (!ids.length) return;
    setList((l) => l.map((a) => (ids.includes(a.id) ? { ...a, seenAt: new Date().toISOString() } : a)));
    if (!SMS_ON) { writeJson(SEEN, Array.from(new Set([...demoSeen(), ...ids]))); return; }
    await rpc("my_alerts_seen", { p_ids: ids }).catch(() => { /* tries again next time it's tapped */ });
  };
  return { list, unseen: list.filter((a) => !a.seenAt), seen };
}

/** Calendar + Live board: who was told about each booking today and whether they saw it. Desk roles only. */
export type Told = { name: string; kind: StaffAlert["kind"]; at: string; seenAt: string | null; staffId: string };
export function useTold(salonId: string, live: boolean): Record<string, Told[]> {
  const [map, setMap] = useState<Record<string, Told[]>>({});
  const [from, to] = dayRange();
  const appts = useAppts(live ? "" : salonId, from, to);
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((x) => x + 1); window.addEventListener("nailpos:alerts", f); window.addEventListener("storage", f);
    return () => { window.removeEventListener("nailpos:alerts", f); window.removeEventListener("storage", f); }; }, []);
  useEffect(() => {
    if (live) return;
    const seen = new Set(demoSeen());
    const out: Record<string, Told[]> = {};
    for (const a of appts) if (isHere(a) && a.staffId) {
      const name = DEMO_DESK.staff.find((s) => s.id === a.staffId)?.name ?? "";
      out[a.id] = [{ name, kind: "checkin_mine", at: a.arrivedAt!, seenAt: seen.has(a.id) ? a.arrivedAt! : null, staffId: a.staffId }];
    }
    setMap(out);
  }, [live, appts, tick]);
  // Desk: "Kim was told · seen" updates the moment the tech taps Got it (bell on staff_alerts), not 15 s later.
  useLivePull(salonId, live, () => {
    void rpc<{ appt_id: string; membership_id: string; name: string; kind: StaffAlert["kind"]; at: string; seen_at: string | null }[]>("checkin_alerts_day", { p_salon: salonId, p_from: from, p_to: to })
      .then((r) => {
        const out: Record<string, Told[]> = {};
        for (const x of r ?? []) (out[x.appt_id] ??= []).push({ name: x.name, kind: x.kind, at: x.at, seenAt: x.seen_at, staffId: x.membership_id });
        setMap(out);
      }).catch(() => { /* older database or offline: nothing shown */ });
  }, ["appointments", "staff_alerts"]);
  return map;
}

/** The booked tech's line for one booking ("Kim was told · seen 10:04"). */
export const techTold = (told: Told[] | undefined, staffId?: string | null) => told?.find((t) => t.staffId === staffId) ?? null;
