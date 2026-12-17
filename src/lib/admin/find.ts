// Founder Admin · Ctrl/⌘ K (Dec 17, Salons follow-up): find a salon by its name, owner or the owner's phone (last 4),
// or jump to an admin page. Pure rules here (tested in find.test.ts); the box is src/app/admin/AdminFind.tsx.
import type { SalonFacts } from "./health";

export type AdminHit = { kind: "salon"; id: string; name: string; sub: string } | { kind: "page"; href: string; name: string; sub: string };

export const ADMIN_PAGES: { href: string; name: string; sub: string; words: string }[] = [
  { href: "/admin", name: "Home", sub: "Alerts and today", words: "home alerts inbox today money" },
  { href: "/admin/salons", name: "Salons", sub: "Every salon", words: "salons table list" },
  { href: "/admin/salons?add=1", name: "Add salon by invite", sub: "New salon", words: "add new invite salon owner" },
  { href: "/admin/support", name: "Support", sub: "Owner-granted access", words: "support access help" },
  { href: "/admin/waitlist", name: "Waitlist", sub: "Signups", words: "waitlist signups emails" },
  { href: "/admin/system", name: "System", sub: "Checks and costs", words: "system checks costs stripe" },
];

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

/** Salons first (name or owner starts a word, then anywhere; 4 digits = owner phone last 4), then pages. Empty = every salon A–Z (max 8). */
export function adminFind(q: string, salons: SalonFacts[], max = 8): AdminHit[] {
  const n = norm(q);
  const sal = (s: SalonFacts): AdminHit => ({ kind: "salon", id: s.salon_id, name: s.salon_name, sub: [s.owner_name, `${s.staff ?? 0} people`].filter(Boolean).join(" · ") });
  if (!n) return [...salons].sort((a, b) => a.salon_name.localeCompare(b.salon_name)).slice(0, max).map(sal);
  const digits = /^\d{4}$/.test(n) ? n : "";
  const score = (s: SalonFacts) => {
    if (digits) return (s.owner_phone ?? "").replace(/\D/g, "").endsWith(digits) ? 0 : -1;
    const hay = [norm(s.salon_name), norm(s.owner_name ?? "")];
    if (hay.some((h) => h.startsWith(n))) return 0;
    if (hay.some((h) => h.split(/\s+/).some((w) => w.startsWith(n)))) return 1;
    if (hay.some((h) => h.includes(n))) return 2;
    return -1;
  };
  const found = salons.map((s) => [s, score(s)] as const).filter(([, sc]) => sc >= 0)
    .sort((a, b) => a[1] - b[1] || a[0].salon_name.localeCompare(b[0].salon_name)).slice(0, max).map(([s]) => sal(s));
  const pages = digits ? [] : ADMIN_PAGES.filter((p) => norm(p.name).includes(n) || p.words.split(" ").some((w) => w.startsWith(n)))
    .map((p): AdminHit => ({ kind: "page", href: p.href, name: p.name, sub: p.sub }));
  return [...found, ...pages];
}
