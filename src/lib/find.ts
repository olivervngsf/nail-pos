// Find anything (design "Twenty CRM ideas" frame D, Dec 13): Ctrl/⌘ K on any desk screen = one box for clients,
// tickets, bookings and "do something". Pure rules here (tested in find.test.ts); the box is src/components/FindAnything.tsx.
import { useSyncExternalStore } from "react";
import type { Role } from "@/lib/auth";

/* ---------- open / shown, shared by the box and the top bar button ---------- */
let on = false;
const subs = new Set<() => void>();
const ping = () => subs.forEach((f) => f());
/** The box is mounted on this screen (so the top bar shows its button). */
export function setFindOn(v: boolean) { if (on !== v) { on = v; ping(); } }
export const useFindOn = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => on, () => false);
export const FIND_EVENT = "nailpos:find";
export const openFind = () => window.dispatchEvent(new Event(FIND_EVENT));

/** Screens where the box works: desk screens only (not the tech app, admin, client pages, sign-in, setup). */
const DESK = ["/today", "/calendar", "/checkout", "/clients", "/numbers", "/close-day", "/payouts", "/gift-cards", "/settings", "/me", "/earnings", "/clock", "/loyalty"];
export const isDeskPath = (p: string) => DESK.some((d) => p === d || p.startsWith(d + "/"));

/* ---------- "do something" commands ---------- */
export type Cmd = { key: string; href: string; words: string; roles?: Role[] };
export const CMDS: Cmd[] = [
  { key: "newTicket", href: "/checkout?new=1", words: "new ticket checkout charge" },
  { key: "walkIn", href: "/today", words: "walk in walk-in waitlist" },
  { key: "book", href: "/calendar?view=day", words: "book booking appointment calendar" },
  { key: "today", href: "/today", words: "today home desk" },
  { key: "calendar", href: "/calendar", words: "calendar schedule week month" },
  { key: "checkout", href: "/checkout", words: "checkout tickets open paid" },
  { key: "clients", href: "/clients", words: "clients customers" },
  { key: "newClient", href: "/clients?new=1", words: "new client add customer" },
  { key: "giftCards", href: "/gift-cards", words: "gift cards balance" },
  { key: "closeDay", href: "/close-day", words: "close day end of day cash drawer z report", roles: ["owner", "manager"] },
  { key: "payouts", href: "/payouts", words: "payout sheet pay team tips commission", roles: ["owner", "manager"] },
  { key: "numbers", href: "/numbers", words: "numbers insights sales report kpi", roles: ["owner"] },
  { key: "timeClock", href: "/clock", words: "time clock clock in out" },
  { key: "settings", href: "/settings", words: "settings setup salon info" },
  { key: "team", href: "/settings/team", words: "team staff techs pin", roles: ["owner", "manager"] },
  { key: "menu", href: "/settings/menu", words: "service menu prices services", roles: ["owner", "manager"] },
];
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

/** Commands this role may use that match the words typed (every typed word starts a word of the label or keywords). */
export function matchCmds(q: string, role: Role, label: (key: string) => string): Cmd[] {
  const ok = CMDS.filter((c) => !c.roles || c.roles.includes(role));
  const qs = norm(q).split(/\s+/).filter(Boolean);
  if (!qs.length) return ok.slice(0, 5);
  return ok.filter((c) => {
    const words = norm(`${label(c.key)} ${c.words}`).split(/[^a-z0-9]+/);
    return qs.every((w) => words.some((x) => x.startsWith(w)));
  });
}

/** "lin" in "Linh Tran" → [["", false], ["Lin", true], ["h Tran", false]] (accents ignored, first match only). */
export function hiParts(text: string, q: string): [string, boolean][] {
  const w = norm(q.trim());
  if (!w) return [[text, false]];
  const i = norm(text).indexOf(w);
  if (i < 0) return [[text, false]];
  return ([[text.slice(0, i), false], [text.slice(i, i + w.length), true], [text.slice(i + w.length), false]] as [string, boolean][]).filter(([s]) => s);
}

/** Matches a ticket or booking: "#1284" / "1284" = its number, else the client's name (accents ignored). */
export function matchesThing(q: string, name: string | undefined, num?: number): boolean {
  const t = q.trim();
  if (!t) return false;
  const n = /^#?\d+$/.test(t) ? Number(t.replace("#", "")) : null;
  if (n !== null) return num === n;
  return !!name && norm(name).split(/\s+/).some((w) => w.startsWith(norm(t))) || (!!name && norm(name).startsWith(norm(t)));
}

/** Two letters for the round icon: "Linh Tran" → "LT". */
export const initials2 = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
