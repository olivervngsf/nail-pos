// "Are you an admin?" step for demo numbers (Oliver, Dec 19).
// A demo number (555-010-xxxx) typed on a locked device → "This is a demo number. Confirm you're an admin."
// The admin confirms (Google or own phone) → we open this device for demo logins (12h pass), sign the admin out,
// and text the code to the demo number. Not an admin → "This number is for demos" and nothing opens.
// The wanted demo number rides through the trip to Google in sessionStorage (same tab), for 15 minutes.
import { isDemoPhone } from "@/lib/demoLock";

export const WANT_KEY = "nailpos.demoWant";
const WANT_MIN = 15;

export type DemoWant = { phone: string; at: number };

/** The demo number waiting for an admin to confirm; null when missing, broken, not a demo number or older than 15 min. */
export function readWant(raw: string | null, now = Date.now()): DemoWant | null {
  if (!raw) return null;
  try {
    const w = JSON.parse(raw) as Partial<DemoWant>;
    if (typeof w.phone !== "string" || typeof w.at !== "number" || !isDemoPhone(w.phone)) return null;
    return now - w.at <= WANT_MIN * 60_000 && w.at <= now ? { phone: w.phone, at: w.at } : null;
  } catch {
    return null;
  }
}

export function saveWant(phone: string) {
  try { sessionStorage.setItem(WANT_KEY, JSON.stringify({ phone, at: Date.now() })); } catch { /* private mode */ }
}
export function takeWant(): DemoWant | null {
  try {
    const w = readWant(sessionStorage.getItem(WANT_KEY));
    sessionStorage.removeItem(WANT_KEY);
    return w;
  } catch {
    return null;
  }
}
export function clearWant() {
  try { sessionStorage.removeItem(WANT_KEY); } catch { /* ignore */ }
}

export const DEMO_ASK = {
  title: "This is a demo number",
  lead: "Confirm you're a PolishOS admin. We open demo logins on this device for 12h, then text the code to this number.",
  phoneWay: "Confirm with my admin phone",
  notAdmin: "Not an admin? This number is for demos. Ask us for a walkthrough.",
  refused: "This number is for demos. Ask us for a walkthrough.",
  adminPhoneTitle: "Sign in as admin",
  adminPhoneLead: "Your own number first. Then we open the demo number.",
  opened: "Demo logins open on this device for 12h.",
};
