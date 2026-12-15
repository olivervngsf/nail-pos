// Onboarding part 1 (Dec 15): PolishOS already knows the salon from the sales call.
// The invite carries those facts; setup starts filled in and the owner only checks them.
import { fmtPhone } from "./data";

export type InviteFacts = {
  name?: string | null; phone?: string | null; address?: string | null; state?: string | null;
  owner_name?: string | null; owner_phone?: string | null; owner_email?: string | null;
};
type Fillable = {
  salonName: string; salonPhone: string; address: string; state: string;
  ownerName: string; ownerPhone: string; ownerEmail: string;
};
const KEYS: [keyof Fillable, keyof InviteFacts][] = [
  ["salonName", "name"], ["salonPhone", "phone"], ["address", "address"],
  ["ownerName", "owner_name"], ["ownerPhone", "owner_phone"], ["ownerEmail", "owner_email"],
];
const phoneish = (k: keyof Fillable) => k === "salonPhone" || k === "ownerPhone";
const show = (k: keyof Fillable, v: string) => (phoneish(k) ? fmtPhone(v.replace(/^\+1/, "")) : v.trim());

/** Fills only what the owner left empty; never overwrites what they typed. Returns the new state + the keys it filled. */
export function applyPrefill<T extends Fillable>(s: T, f: InviteFacts | null | undefined): { state: T; filled: string[] } {
  if (!f) return { state: s, filled: [] };
  const next = { ...s };
  const filled: string[] = [];
  for (const [k, fk] of KEYS) {
    const v = f[fk];
    if (typeof v === "string" && v.trim() && !String(next[k]).trim()) { (next[k] as string) = show(k, v); filled.push(k); }
  }
  // State: only when the invite has one and the owner never touched it (still the default CA).
  if (f.state && f.state !== "CA" && s.state === "CA") { next.state = f.state; filled.push("state"); }
  return { state: next, filled };
}
