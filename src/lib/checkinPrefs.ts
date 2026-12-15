// Check-in alerts: who gets one (pure rules, tested). Same three layers as the database (_checkin_prefs):
// role default → the salon's pick per role → the person's own pick. Hooks + screens: checkinAlerts.ts.
import type { Role } from "@/lib/auth";

export type AlertPrefs = { mine: boolean; any: boolean; sound: boolean; buzz: boolean };
export type RolePick = { mine?: boolean; any?: boolean };
export type CheckinSettings = { roles: Partial<Record<Role, RolePick>>; sms: "off" | "want" };
export const ROLES: Role[] = ["owner", "manager", "front_desk", "tech"];

/** Layer 1 (same as _checkin_default): everyone hears about their own client; front desk also hears about any client. */
export const roleDefault = (r: Role): { mine: boolean; any: boolean } => ({ mine: true, any: r === "front_desk" });
/** Layers 1 + 2: what the salon gives a role. */
export const forRole = (s: CheckinSettings | null | undefined, r: Role) => ({ ...roleDefault(r), ...(s?.roles?.[r] ?? {}) });
/** Layers 1 + 2 + 3: what one person gets. */
export function prefsFor(s: CheckinSettings | null | undefined, r: Role, mine: Partial<AlertPrefs> = {}): AlertPrefs {
  return { sound: true, buzz: true, ...forRole(s, r), ...mine };
}
export const emptyCheckin = (): CheckinSettings => ({ roles: {}, sms: "off" });

/** Texting the tech (not on yet): the same 2¢ per text part as promo texts, from the salon's text credit. */
export const SMS_CENTS = 2;
/** Plain example for the owner: n check-ins a day for 30 days. */
export const smsMonthCents = (perDay: number) => perDay * 30 * SMS_CENTS;
