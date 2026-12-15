"use client";
// Roles + permissions the owner sets (Settings → Roles + permissions). Same rules as the database (_role_can):
// owner = everything; manager / front desk = the defaults below unless the owner changed them; tech = never an OK.
// One copy per salon, cached on the device so screens decide instantly (and offline).
import { useEffect, useState } from "react";
import { rpc, type Role } from "@/lib/auth";

export const OK_PERMS = ["ok.discount", "ok.refund", "ok.close", "ok.client", "ok.menu"] as const;
export const SET_PERMS = ["set.salon", "set.team", "set.pay", "set.clients", "set.money", "set.safety"] as const;
/** What a tech may do with their OWN bookings on their phone (Oliver, Dec 12). All on unless the owner turns one off.
 *  The database checks the same switches (staff_book, staff_appt_change, staff_appt_cancel). A paid ticket is always locked. */
export const TECH_PERMS = ["tech.book", "tech.edit", "tech.cancel", "tech.clients"] as const;
/** The three booking switches (Roles → "Own bookings on their phone"). `tech.clients` = Clients tab, OFF by default (Oliver, Dec 15). */
export const TECH_BOOK = ["tech.book", "tech.edit", "tech.cancel"] as const;
export type TechPerm = (typeof TECH_PERMS)[number];
export type Perm = (typeof OK_PERMS)[number] | (typeof SET_PERMS)[number] | TechPerm;
export type EditRole = "manager" | "front_desk";
export type PermRole = EditRole | "tech";
/** Per-tech switches (Oliver, Dec 13): `techs[membershipId]` = only what differs from the "all techs" column. */
export type TechOwn = Record<string, Partial<Record<TechPerm, boolean>>>;
export type RolePerms = Partial<Record<PermRole, Partial<Record<Perm, boolean>>>> & { techs?: TechOwn };
export type OkPurpose = "discount" | "refund" | "close" | "client" | "menu";

/** What a role may do before the owner changes anything (= how the app worked before this page). */
export function permDefault(role: Role, perm: Perm): boolean {
  if (perm === "tech.clients") return false; // Clients tab hidden for techs until the owner turns it on
  if (perm.startsWith("tech.")) return true;
  if (role === "owner") return true;
  if (role === "manager") return true;
  return false; // front desk + tech: no OKs, no Settings
}

/** May this role do it in this salon? Front desk never opens Settings; techs never OK anything.
 *  Tech powers: pass the tech's membership id to use their own switches first (same rule as the database's _tech_may). */
export function can(perms: RolePerms | null | undefined, role: Role, perm: Perm, who?: string): boolean {
  if (role === "owner") return true;
  if (perm.startsWith("tech.")) {
    if (role !== "tech") return role === "manager" || role === "front_desk"; // the desk is never limited by tech switches
    const own = who ? perms?.techs?.[who]?.[perm as TechPerm] : undefined;
    if (typeof own === "boolean") return own;
    const v = perms?.tech?.[perm];
    return typeof v === "boolean" ? v : permDefault(role, perm);
  }
  if (role !== "manager" && role !== "front_desk") return false;
  if (role === "front_desk" && perm.startsWith("set.")) return false;
  const v = perms?.[role]?.[perm];
  return typeof v === "boolean" ? v : permDefault(role, perm);
}
export const canOk = (perms: RolePerms | null | undefined, role: Role, purpose: OkPurpose) => can(perms, role, `ok.${purpose}`);

/** Only what differs from the defaults (what role_perms_save keeps). */
export function diffFromDefaults(p: RolePerms): RolePerms {
  const out: RolePerms = {};
  for (const r of ["manager", "front_desk"] as EditRole[]) {
    const one: Partial<Record<Perm, boolean>> = {};
    for (const k of [...OK_PERMS, ...SET_PERMS]) {
      if (r === "front_desk" && k.startsWith("set.")) continue;
      const v = p[r]?.[k];
      if (typeof v === "boolean" && v !== permDefault(r, k)) one[k] = v;
    }
    if (Object.keys(one).length) out[r] = one;
  }
  const tech: Partial<Record<Perm, boolean>> = {};
  for (const k of TECH_PERMS) { const v = p.tech?.[k]; if (typeof v === "boolean" && v !== permDefault("tech", k)) tech[k] = v; }
  if (Object.keys(tech).length) out.tech = tech;
  // Each tech: only switches that differ from the "all techs" column (so changing the column later still reaches them).
  const techs: TechOwn = {};
  for (const [id, own] of Object.entries(p.techs ?? {})) {
    const one: Partial<Record<TechPerm, boolean>> = {};
    for (const k of TECH_PERMS) { const v = own?.[k]; if (typeof v === "boolean" && v !== can(out, "tech", k)) one[k] = v; }
    if (Object.keys(one).length) techs[id] = one;
  }
  if (Object.keys(techs).length) out.techs = techs;
  return out;
}

/** Quick levels (board "Roles + Permissions", mix of A + D): one tap fills a role's column, the grid fine-tunes it.
 *  Each role's default level = how the app worked before (manager Standard = everything, front desk Careful = no OKs). */
export type Level = "careful" | "standard" | "trusted";
const ALL_OK = [...OK_PERMS] as Perm[];
const ALL_SET = [...SET_PERMS] as Perm[];
export const LEVELS: Record<EditRole, { key: Level; on: Perm[] }[]> = {
  manager: [
    { key: "careful", on: ["ok.discount", "ok.client", "ok.menu", "set.salon", "set.clients"] },
    { key: "standard", on: [...ALL_OK, ...ALL_SET] },
  ],
  front_desk: [
    { key: "careful", on: [] },
    { key: "standard", on: ["ok.discount"] },
    { key: "trusted", on: ALL_OK },
  ],
};
export const permsFor = (role: EditRole): Perm[] => (role === "manager" ? [...ALL_OK, ...ALL_SET] : ALL_OK);

/** The level this role's switches match right now, or null (= Custom). */
export function levelOf(p: RolePerms, role: EditRole): Level | null {
  const hit = LEVELS[role].find((l) => permsFor(role).every((k) => can(p, role, k) === l.on.includes(k)));
  return hit?.key ?? null;
}
/** Set every switch of a role to a level. */
export function applyLevel(p: RolePerms, role: EditRole, level: Level): RolePerms {
  const l = LEVELS[role].find((x) => x.key === level);
  if (!l) return p;
  return { ...p, [role]: Object.fromEntries(permsFor(role).map((k) => [k, l.on.includes(k)])) };
}

const KEY = (salon: string) => `nailpos.roles.${salon}`;
export function cachedPerms(salon: string): RolePerms {
  try { return JSON.parse(localStorage.getItem(KEY(salon)) ?? "{}") as RolePerms; } catch { return {}; }
}
export function storePerms(salon: string, p: RolePerms) { try { localStorage.setItem(KEY(salon), JSON.stringify(p)); } catch { /* storage blocked */ } }

/** The salon's permissions: device copy first, then the server once (test copy = device only). */
export function useRolePerms(salonId: string | null | undefined, demo = false) {
  const [perms, setPerms] = useState<RolePerms>({});
  useEffect(() => {
    if (!salonId) return;
    setPerms(cachedPerms(salonId));
    if (demo || salonId === "demo") return;
    let live = true;
    void rpc<RolePerms>("role_perms_get", { p_salon: salonId }).then((p) => { if (!live) return; const v = p ?? {}; storePerms(salonId, v); setPerms(v); }).catch(() => { /* offline: keep the copy */ });
    return () => { live = false; };
  }, [salonId, demo]);
  return perms;
}
