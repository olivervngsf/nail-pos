// Demo logins (Lotus Demo Nails): Supabase test phone numbers 555-010-0001…0009 sign in with a fixed code.
// Oliver (Dec 18, option B): keep the numbers, but they only work on a device a platform admin unlocked.
// Admin → System → Demo logins → "Unlock this device" = a pass signed by our server (12h, kept on the device).
// No pass = the app refuses to send the code, and signs out any demo login that is already open (DemoGate).
// Pure rules here (tested); signing lives in src/lib/server/demoPass.ts.

/** Hours an unlock lasts on one device. */
export const PASS_HOURS = 12;
/** Where the pass is kept on the device. Not cleared by signOut(): the admin signs out, then signs in as a demo number. */
export const PASS_KEY = "nailpos.demoPass";

/** Any 555-010-xxxx number (the demo block), with or without +1 / punctuation. */
export function isDemoPhone(phone: string | null | undefined): boolean {
  const d = (phone ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return /^555010\d{4}$/.test(d);
}

export type DemoPass = { exp: number; sig: string };

/** Parse the saved pass; null when missing, broken or past its time. */
export function readPass(raw: string | null, now = Date.now()): DemoPass | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<DemoPass>;
    if (typeof p.exp !== "number" || typeof p.sig !== "string" || !p.sig) return null;
    return p.exp > now ? { exp: p.exp, sig: p.sig } : null;
  } catch {
    return null;
  }
}

/** Shown when a demo number is used on a device nobody unlocked. */
export const DEMO_LOCKED = {
  en: "This is a PolishOS demo login. Only PolishOS admins can open it. Ask PolishOS for a walkthrough.",
  vi: "Đây là tài khoản demo của PolishOS. Chỉ quản trị PolishOS mới mở được. Hãy liên hệ PolishOS để được hướng dẫn.",
};
