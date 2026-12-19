// "Open demo as…" (Oliver, Dec 19): a platform admin opens Lotus Demo Nails as one demo person in one tap,
// from Admin → System → Demo logins. No numbers or codes to type.
// Steps: open this device for demos (12h pass) → sign the admin out → sign in as the demo number with its fixed test code.
import { sendCode, verifyCode } from "@/lib/auth";
import { unlockDemo } from "@/lib/demoGate";
import { signOut } from "@/lib/auth";
import { isDemoPhone } from "@/lib/demoLock";

/** Supabase test phone code for the demo numbers (Auth → Phone → Test phone numbers). Useless without the device pass. */
export const DEMO_CODE = "123456";

/** Who you can open the demo as (supabase/seed/test_salon.sql, same rows on live as Lotus Demo Nails). */
export const DEMO_PEOPLE = [
  { phone: "5550100001", name: "Lan", role: "Owner" },
  { phone: "5550100002", name: "Mai", role: "Manager" },
  { phone: "5550100003", name: "Hanh", role: "Front desk" },
  { phone: "5550100005", name: "Kim", role: "Tech" },
] as const;

/** null = signed in as the demo person; else a plain error. The admin is signed out either way once the pass is made. */
export async function openDemoAs(phone: string): Promise<string | null> {
  try {
    await unlockDemo();
  } catch (e) {
    return (e as Error).message;
  }
  await signOut();
  return (await sendCode(phone)) ?? (await verifyCode(phone, DEMO_CODE));
}

/* ---------- Sign-in screen (Oliver, Dec 19): demo number + code first, then "Confirm you're an admin" (Google) ----------
 * On a device nobody opened for demos, the typed number + code wait in sessionStorage (same tab, 15 min) while the
 * admin signs in with Google; back on /login the app opens the device (12h pass), signs the admin out and signs the
 * demo number in with the code they typed. The device then remembers for 12h: no more asking. */

export const WANT_KEY = "nailpos.demoWant";
const WANT_MIN = 15;
export type DemoWant = { phone: string; code: string; at: number };

/** The demo sign-in waiting for an admin; null when missing, broken, not a demo number, no 6-digit code or older than 15 min. */
export function readWant(raw: string | null, now = Date.now()): DemoWant | null {
  if (!raw) return null;
  try {
    const w = JSON.parse(raw) as Partial<DemoWant>;
    if (typeof w.phone !== "string" || !isDemoPhone(w.phone) || typeof w.code !== "string" || !/^\d{6}$/.test(w.code)) return null;
    if (typeof w.at !== "number" || w.at > now || now - w.at > WANT_MIN * 60_000) return null;
    return { phone: w.phone, code: w.code, at: w.at };
  } catch {
    return null;
  }
}
export function saveWant(phone: string, code: string) {
  try { sessionStorage.setItem(WANT_KEY, JSON.stringify({ phone, code, at: Date.now() })); } catch { /* private mode */ }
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

/** After the admin signed in (Google or phone): open this device, sign the admin out, sign the demo number in. */
export async function finishDemo(w: DemoWant, isAdmin: boolean): Promise<string | null> {
  if (!isAdmin) { await signOut(); return DEMO_ASK.refused; }
  try { await unlockDemo(); } catch (e) { await signOut(); return (e as Error).message; }
  await signOut();
  return (await sendCode(w.phone)) ?? (await verifyCode(w.phone, w.code));
}

export const DEMO_ASK = {
  title: "Confirm you're an admin",
  lead: "This is a demo number. Sign in with your admin account once and this device opens demo logins for 12h.",
  phoneWay: "Use my admin phone",
  notAdmin: "Not an admin? This number is for demos. Ask us for a walkthrough.",
  refused: "This number is for demos. Ask us for a walkthrough.",
  adminPhoneTitle: "Sign in as admin",
  adminPhoneLead: "Your own number. Then we sign in the demo number.",
};
