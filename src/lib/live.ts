"use client";
// Live updates (Dec 14): the database rings a bell for a salon when a ticket, its lines, a payment or a booking changes
// (trigger `_live_ping` → Supabase Realtime, private channel `salon:<id>`). The bell carries no data, only which table
// changed; every screen then pulls the fresh copy the way it always did. One channel per salon per device, shared by
// every screen that listens. If the channel drops (bad internet, server restart), screens fall back to pulling every
// few seconds until it is back. Rules for timing live in `liveTiming` (tested).
import { useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";

export type LiveTable = "tickets" | "ticket_lines" | "payments" | "appointments" | "staff_alerts";
type Listener = (tables: Set<LiveTable>) => void;
type Hub = { ch: RealtimeChannel | null; up: boolean; listeners: Set<Listener>; status: Set<(up: boolean) => void>; retry?: ReturnType<typeof setTimeout>; tries: number };

/** Pull timing: quick when the bell works (just a safety net), quicker when it doesn't. Bells within `debounce` ms = one pull. */
export const liveTiming = { connectedMs: 60_000, fallbackMs: 5_000, debounceMs: 250 } as const;
/** How often to pull, given whether the bell is connected. */
export const pollEvery = (up: boolean) => (up ? liveTiming.connectedMs : liveTiming.fallbackMs);

const hubs = new Map<string, Hub>();

function open(salonId: string, hub: Hub) {
  const sb = getSupabase();
  if (!sb) return;
  void (async () => {
    try { await sb.realtime.setAuth(); } catch { /* no session yet: the channel is refused and we retry */ }
    if (!hubs.has(salonId) || hub.ch) return;
    const ch = sb.channel(`salon:${salonId}`, { config: { private: true } });
    hub.ch = ch;
    ch.on("broadcast", { event: "change" }, (m) => {
      const t = (m.payload as { t?: string } | undefined)?.t as LiveTable | undefined;
      const set = new Set<LiveTable>(t ? [t] : ["tickets", "ticket_lines", "payments", "appointments", "staff_alerts"]);
      hub.listeners.forEach((f) => f(set));
    });
    ch.subscribe((s) => {
      const up = s === "SUBSCRIBED";
      if (up) hub.tries = 0;
      if (up !== hub.up) { hub.up = up; hub.status.forEach((f) => f(up)); }
      if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
        // Drop it and try again later (1 s, 2 s, 4 s … up to 30 s); screens poll quickly meanwhile.
        if (hub.ch === ch) { hub.ch = null; void sb.removeChannel(ch); }
        if (!hubs.has(salonId) || hub.retry) return;
        const wait = Math.min(30_000, 1000 * 2 ** hub.tries++);
        hub.retry = setTimeout(() => { hub.retry = undefined; if (hubs.has(salonId) && !hub.ch) open(salonId, hub); }, wait);
      }
    });
  })();
}

/** Listen for the salon's bell. Returns a stop function. `onStatus` hears connected / not connected. */
export function listenSalon(salonId: string, fn: Listener, onStatus?: (up: boolean) => void): () => void {
  let hub = hubs.get(salonId);
  if (!hub) { hub = { ch: null, up: false, listeners: new Set(), status: new Set(), tries: 0 }; hubs.set(salonId, hub); open(salonId, hub); }
  hub.listeners.add(fn);
  if (onStatus) { hub.status.add(onStatus); onStatus(hub.up); }
  const h = hub;
  return () => {
    h.listeners.delete(fn);
    if (onStatus) h.status.delete(onStatus);
    if (h.listeners.size) return;
    hubs.delete(salonId);
    clearTimeout(h.retry);
    const sb = getSupabase();
    if (h.ch && sb) void sb.removeChannel(h.ch);
  };
}

/**
 * Keep a screen fresh: runs `pull` now, right after the salon's bell rings for one of `tables`, when the screen comes
 * back into view or the internet comes back, and on a timer (60 s while the bell works, 5 s while it doesn't).
 * `salonId` may be a list (a person in 2 salons, e.g. check-in alerts): it listens to every one; "works" = all connected.
 * `active` false (test copy, no salon yet) = nothing runs. `pull` may change every render; the latest one is used.
 */
export function useLivePull(salonId: string | string[] | null | undefined, active: boolean, pull: () => void, tables: LiveTable[] = ["tickets", "ticket_lines", "payments", "appointments"]) {
  const latest = useRef(pull);
  latest.current = pull;
  const key = tables.join(",");
  const salons = (Array.isArray(salonId) ? salonId : salonId ? [salonId] : []).filter(Boolean);
  const salonKey = Array.from(new Set(salons)).sort().join(",");
  useEffect(() => {
    if (!active || !salonKey) return;
    const want = new Set(key.split(",") as LiveTable[]);
    const ids = salonKey.split(",");
    const ups = new Map<string, boolean>(ids.map((id) => [id, false]));
    const allUp = () => [...ups.values()].every(Boolean);
    let up = false, timer: ReturnType<typeof setInterval> | undefined, soon: ReturnType<typeof setTimeout> | undefined;
    const run = () => { if (document.visibilityState !== "hidden") latest.current(); };
    const arm = () => { clearInterval(timer); timer = setInterval(run, pollEvery(up)); };
    const ring = (t: Set<LiveTable>) => {
      if (![...t].some((x) => want.has(x))) return;
      clearTimeout(soon);
      soon = setTimeout(run, liveTiming.debounceMs);
    };
    const back = () => run();
    let ready = false;
    const stops = ids.map((id) => listenSalon(id, ring, (u) => {
      ups.set(id, u);
      const was = up; up = allUp(); arm();
      if (ready && u && !was && up) run(); // bell back: catch up on what we missed
    }));
    ready = true;
    run(); arm();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => { stops.forEach((f) => f()); clearInterval(timer); clearTimeout(soon); document.removeEventListener("visibilitychange", back); window.removeEventListener("online", back); };
  }, [salonKey, active, key]);
}
