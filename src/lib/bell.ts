"use client";
// The Bell (Dec 16, Oliver: notices show a few seconds, then leave; nothing waits for a tap). An alert that timed out
// (Ready to pay, Client checked in, tech New booking) lands here so it is never lost: one list per device, newest
// first, kept 2 days, at most 30. A tap on Got it / Open is "handled" and never lands here. Rules below are pure + tested.
import { useEffect, useState } from "react";

export type BellKind = "ready" | "checkin" | "booking" | "cancel";
export type BellItem = { id: string; kind: BellKind; title: string; sub?: string; href?: string; at: string };

const KEY = "nailpos.bell";
const READ = "nailpos.bellRead";
const EVT = "nailpos:bell";
export const BELL_MAX = 30;
export const BELL_DAYS = 2;

/** Add one (same id = replaced, moves to the top), drop old ones, keep the newest BELL_MAX. */
export function mergeBell(list: BellItem[], item: BellItem, now: number): BellItem[] {
  return pruneBell([item, ...list.filter((x) => x.id !== item.id)], now);
}
/** Drop items older than BELL_DAYS, newest first, at most BELL_MAX. */
export function pruneBell(list: BellItem[], now: number): BellItem[] {
  const old = now - BELL_DAYS * 86400_000;
  return list
    .filter((x) => x && x.id && new Date(x.at).getTime() >= old)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, BELL_MAX);
}
/** How many came in after the bell was last opened. */
export const unreadOf = (list: BellItem[], readAt: string | null) => list.filter((x) => !readAt || x.at > readAt).length;

const read = (): BellItem[] => { try { return JSON.parse(localStorage.getItem(KEY) || "[]") as BellItem[]; } catch { return []; } };
export function addBell(item: BellItem) {
  try { localStorage.setItem(KEY, JSON.stringify(mergeBell(read(), item, Date.now()))); } catch { /* storage blocked */ }
  window.dispatchEvent(new Event(EVT));
}
export function markBellRead() {
  try { localStorage.setItem(READ, new Date().toISOString()); } catch { /* storage blocked */ }
  window.dispatchEvent(new Event(EVT));
}

/** The list + unread count on this device, live (other tabs too). */
export function useBell() {
  const [st, setSt] = useState<{ items: BellItem[]; unread: number }>({ items: [], unread: 0 });
  useEffect(() => {
    const load = () => {
      const items = pruneBell(read(), Date.now());
      let r: string | null = null; try { r = localStorage.getItem(READ); } catch { /* blocked */ }
      setSt({ items, unread: unreadOf(items, r) });
    };
    load();
    const st2 = (e: StorageEvent) => { if (e.key === KEY || e.key === READ) load(); };
    window.addEventListener(EVT, load); window.addEventListener("storage", st2);
    return () => { window.removeEventListener(EVT, load); window.removeEventListener("storage", st2); };
  }, []);
  return st;
}
