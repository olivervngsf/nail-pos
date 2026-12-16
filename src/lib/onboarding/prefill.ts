// Onboarding part 1 (Dec 15): PolishOS already knows the salon from the sales call.
// The invite carries those facts; setup starts filled in and the owner only checks them.
import { DAYS, fmtPhone, newInviteCode, type Hours, type PayType, type Role, type Service, type Staff } from "./data";

/** A service / person as the database keeps it (setup_prefill, admin_setup_get, admin_prefill_setup). */
export type DbService = { id: string; cat: string; name: string; minutes: number; priceCents: number; priceFrom?: boolean };
export type DbStaff = { id: string; name: string; phone: string; role: "manager" | "front_desk" | "tech";
  payType?: "commission" | "hourly" | "booth_rent" | null; commissionPct?: number | null; hourlyCents?: number | null; joined?: boolean };
export type DbHours = { on: boolean; open: string | null; close: string | null };

export type InviteFacts = {
  name?: string | null; phone?: string | null; address?: string | null; state?: string | null;
  owner_name?: string | null; owner_phone?: string | null; owner_email?: string | null;
  /** Onboarding part 5: what Founder Admin filled before the invite went out. */
  hours?: DbHours[] | null; services?: DbService[] | null; staff?: DbStaff[] | null;
};

export const ROLE_IN: Record<DbStaff["role"], Exclude<Role, "Owner">> = { manager: "Manager", front_desk: "Front desk", tech: "Tech" };
export const ROLE_OUT: Record<Exclude<Role, "Owner">, DbStaff["role"]> = { Manager: "manager", "Front desk": "front_desk", Tech: "tech" };
export const payIn = (t?: DbStaff["payType"]): PayType => (t === "hourly" ? "Hourly $16" : t === "booth_rent" ? "Booth rent" : "Commission 60%");
export function payOut(p?: PayType): Pick<DbStaff, "payType" | "commissionPct" | "hourlyCents"> {
  if (p === "Hourly $16") return { payType: "hourly", hourlyCents: 1600 };
  if (p === "Booth rent") return { payType: "booth_rent" };
  return { payType: "commission", commissionPct: 60 };
}
/** 7 days from the database, closed days keep the usual times so turning one on looks right. */
export const hoursIn = (h: DbHours[]): Hours[] =>
  DAYS.map((day, i) => ({ day, on: !!h[i]?.on, open: h[i]?.open || (i < 6 ? "09:00" : "10:00"), close: h[i]?.close || (i < 6 ? "19:00" : "17:00") }));
const digits = (p: string) => p.replace(/\D/g, "").slice(-10);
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

type Setupish = { hours: Hours[]; menu: Service[]; svcStage: "choose" | "reading" | "review"; staff: Staff[] };
/** Part 5: hours, menu and team Founder Admin filled in. The menu only when the owner hasn't checked one yet;
 * people are added (never removed, never twice by phone) with their own invite code, texted when setup finishes. */
export function applyAdminPrefill<T extends Setupish>(s: T, f: InviteFacts | null | undefined): { state: T; filled: string[] } {
  if (!f) return { state: s, filled: [] };
  const next = { ...s };
  const filled: string[] = [];
  if (f.hours?.length === 7) { next.hours = hoursIn(f.hours); filled.push("hours"); }
  if (f.services?.length && s.svcStage !== "review") {
    next.menu = f.services.map((v) => ({ id: v.id, cat: v.cat, name: v.name, minutes: v.minutes, priceCents: v.priceCents, priceFrom: !!v.priceFrom, on: true }));
    next.svcStage = "review";
    filled.push("menu");
  }
  const add = (f.staff ?? []).filter((m) => !s.staff.some((x) => x.id === m.id || (x.phone && digits(x.phone) === digits(m.phone))));
  if (add.length) {
    next.staff = [...s.staff, ...add.map((m): Staff => ({ id: m.id, name: m.name, phone: fmtPhone(m.phone.replace(/^\+1/, "")), role: ROLE_IN[m.role] ?? "Tech",
      pay: payIn(m.payType), status: m.joined ? "Joined" : "Invited", inviteCode: m.joined ? undefined : newInviteCode() }))];
    filled.push("team");
  }
  return { state: next, filled };
}
