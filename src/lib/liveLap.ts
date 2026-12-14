"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Live sessions (Dec 14): one lap of light round a card the moment its state changes on THIS screen
 * (tech taps Start → in the chair = blue lap; tech taps Finish → ready to pay = orange lap).
 * Never on page load, a list refresh or coming back to the screen: the first state we see for an id is only remembered.
 */
export type LapColor = "blue" | "orange";

/** Pure: compare each id's state with the last one seen; returns ids that just moved into a lap state. Updates `seen`. */
export function lapChanges(seen: Map<string, string>, items: [id: string, state: string][], lapOn: Record<string, LapColor>): Map<string, LapColor> {
  const out = new Map<string, LapColor>();
  for (const [id, st] of items) {
    const before = seen.get(id);
    seen.set(id, st);
    if (before !== undefined && before !== st && lapOn[st]) out.set(id, lapOn[st]);
  }
  return out;
}

const SEEN = new Map<string, Map<string, string>>(); // per screen ("cal", "today", "live"), kept while the app is open
const LAP_MS = 1700; // a little over --t-lap so the lap ends before the element goes

/** Ids lapping right now (with colour). `scope` keeps screens apart; `key` = a string that changes when any state does. */
export function useLaps(scope: string, items: [string, string][], lapOn: Record<string, LapColor>): Map<string, LapColor> {
  const [laps, setLaps] = useState<Map<string, LapColor>>(() => new Map());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const key = items.map(([i, s]) => `${i}:${s}`).join("|");
  useEffect(() => {
    let seen = SEEN.get(scope);
    if (!seen) { seen = new Map(); SEEN.set(scope, seen); }
    const fresh = lapChanges(seen, items, lapOn);
    if (!fresh.size) return;
    setLaps((m) => new Map([...m, ...fresh]));
    for (const id of fresh.keys()) {
      clearTimeout(timers.current.get(id));
      timers.current.set(id, setTimeout(() => setLaps((m) => { const n = new Map(m); n.delete(id); return n; }), LAP_MS));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, key]);
  useEffect(() => () => { for (const t of timers.current.values()) clearTimeout(t); }, []);
  return laps;
}
