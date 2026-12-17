// Tech phone news (Dec 14, Oliver: "send a notification to the nail tech when someone just added"):
// compare my bookings now with what this phone last saw → new / moved / cancelled. Pure, tested.
import type { Appt } from "./appts";

export type Seen = Record<string, string>; // booking id → start it had when last seen
export type News = { kind: "new" | "moved" | "cancelled"; appt: Appt };

const GONE = new Set(["canceled", "no_show", "walked_out"]);
const live = (a: Appt) => !GONE.has(a.status) && a.status !== "blocked";

/** What changed since `seen` (null = first look on this phone: nothing to tell). Only bookings that haven't ended. */
export function techNews(seen: Seen | null, list: Appt[], now: number, mine: Set<string> = new Set()): News[] {
  if (!seen) return [];
  const out: News[] = [];
  for (const a of list) {
    if (new Date(a.end).getTime() < now || mine.has(a.id)) continue;
    const was = seen[a.id];
    if (live(a)) {
      if (was === undefined) out.push({ kind: "new", appt: a });
      else if (was !== "x" && was !== a.start) out.push({ kind: "moved", appt: a });
    } else if (was !== undefined && was !== "x") out.push({ kind: "cancelled", appt: a });
  }
  return out;
}

/** The new "seen" map: live bookings keep their start, cancelled ones are marked "x" (told once). */
export function seenOf(list: Appt[]): Seen {
  return Object.fromEntries(list.map((a) => [a.id, live(a) ? a.start : "x"]));
}

const MINE = "nailpos.techMine";
/** This phone booked / changed / cancelled / STARTED it itself: no news about it (Dec 17: Start moves the booking
 *  to now, and the tech was told "Twotwo moved to 11:13 AM" about her own tap). */
export function markMine(id: string) {
  try { const s = new Set<string>(JSON.parse(sessionStorage.getItem(MINE) ?? "[]")); s.add(id); sessionStorage.setItem(MINE, JSON.stringify([...s])); } catch { /* private mode */ }
}
export const mine = () => { try { return new Set<string>(JSON.parse(sessionStorage.getItem(MINE) ?? "[]")); } catch { return new Set<string>(); } };
