// Waitlist (polishosapp.com/waitlist): the pure rules shared by the page, the server route and the Founder Admin list.
// The page is look 1+ "Clean · pain solved" (review page https://claude.ai/artifact/B8NtgbvTXDDTnHv4XPSQZB).

export const ROLES = [
  { value: "owner", label: "Owner" },
  { value: "manager", label: "Manager" },
  { value: "desk", label: "Front desk" },
  { value: "tech", label: "Tech" },
] as const;
export type Role = (typeof ROLES)[number]["value"];

export const TECHS = ["1-4", "5-10", "11-20", "20+"] as const;
export type Techs = (typeof TECHS)[number];

/** Trimmed + lower case, or null when it can't be an email. */
export function cleanEmail(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  if (e.length < 5 || e.length > 254) return null;
  return /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(e) ? e : null;
}

export const cleanRole = (v: unknown): Role => (ROLES.some((r) => r.value === v) ? (v as Role) : "owner");
export const cleanTechs = (v: unknown): Techs | null => (TECHS.includes(v as Techs) ? (v as Techs) : null);
/** Where they came from (?src=instagram): letters, digits, - and _ only, 40 max. */
export function cleanSrc(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
  return s || null;
}
export const roleLabel = (r: string) => ROLES.find((x) => x.value === r)?.label ?? r;

/** The "tap to confirm" email. Plain words, one link. */
export function confirmEmail(link: string) {
  const subject = "Confirm your spot on the PolishOS waitlist";
  const text = `Thanks for joining the PolishOS waitlist.\n\nTap to confirm your email:\n${link}\n\nWe open salon by salon and set each one up in person. We'll write when we open near you.\n\nDidn't sign up? Ignore this email and you won't hear from us.\n\nPolishOS · support@polishosapp.com`;
  const html = `<div style="font-family:Inter,Arial,sans-serif;font-size:16px;line-height:1.5;color:#16161a;max-width:520px">
<p style="font-size:20px;font-weight:600;margin:0 0 12px">Thanks for joining the PolishOS waitlist.</p>
<p>Tap the button to confirm your email.</p>
<p><a href="${link}" style="display:inline-block;background:#16161a;color:#fff;text-decoration:none;font-weight:500;padding:12px 20px;border-radius:12px">Confirm my email</a></p>
<p style="color:#5e5e66">We open salon by salon and set each one up in person. We'll write when we open near you.</p>
<p style="color:#7a7a84;font-size:13px">Didn't sign up? Ignore this email and you won't hear from us.<br>PolishOS · support@polishosapp.com</p></div>`;
  return { subject, text, html };
}

/** Where "new signup" notes go (Oliver, Dec 16). Vercel env WAITLIST_NOTIFY_TO can change it; "off" = none. */
export const NOTIFY_TO_DEFAULT = "oliver@polishosapp.com";
export function notifyTo(env: string | undefined) {
  const v = (env ?? "").trim();
  if (v.toLowerCase() === "off") return null;
  return cleanEmail(v) ?? NOTIFY_TO_DEFAULT;
}
const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

/** Short note to us for each NEW email on the list (never for a repeat tap). */
export function newSignupEmail(s: { email: string; role: string; src: string | null; adminLink: string }) {
  const who = roleLabel(s.role);
  const from = s.src ? ` · from ${s.src}` : "";
  const subject = `New waitlist signup: ${s.email}`;
  const text = `${s.email} joined the PolishOS waitlist.\nRole: ${who}${from}\n\nSee everyone: ${s.adminLink}`;
  const html = `<div style="font-family:Inter,Arial,sans-serif;font-size:16px;line-height:1.5;color:#16161a"><p style="margin:0 0 8px"><b style="font-weight:600">${esc(s.email)}</b> joined the PolishOS waitlist.</p><p style="margin:0 0 12px;color:#5e5e66">Role: ${esc(who)}${esc(from)}</p><p><a href="${s.adminLink}">See everyone in Founder Admin → Waitlist</a></p></div>`;
  return { subject, text, html };
}

/** One line of a signup's history (Founder Admin → Waitlist → tap a row). Who + when ride beside it. */
export type WaitLog = { kind: "status" | "note" | "removed"; value: string | null; by_name: string; at: string };
export function logLine(l: Pick<WaitLog, "kind" | "value">) {
  if (l.kind === "status") return `Status → ${statusOf(l.value).label}`;
  if (l.kind === "removed") return "Removed from the list";
  return l.value ?? "";
}

/** CSV for Founder Admin (email, role, techs, source, confirmed, joined, status, note). */
export type WaitStatus = "new" | "contacted" | "demo" | "no_fit";
/** Where each signup stands with us (Founder Admin → Waitlist). Tone = StatusIcon: never colour alone. */
export const STATUSES: { value: WaitStatus; label: string; tone: "watch" | "good" | "none" }[] = [
  { value: "new", label: "New", tone: "watch" },
  { value: "contacted", label: "Contacted", tone: "none" },
  { value: "demo", label: "Demo booked", tone: "good" },
  { value: "no_fit", label: "Not a fit", tone: "none" },
];
export const statusOf = (v: string | null | undefined) => STATUSES.find((s) => s.value === v) ?? STATUSES[0];
export type WaitRow = { id?: string; email: string; role: string; techs: string | null; src: string | null; status?: string; note?: string | null; confirmed_at: string | null; created_at: string };
export function waitlistCsv(rows: WaitRow[]) {
  const q = (v: string | null) => (v == null ? "" : /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const head = "email,role,techs,source,confirmed,joined,status,note";
  return [head, ...rows.map((r) => [r.email, roleLabel(r.role), r.techs, r.src, r.confirmed_at ? "yes" : "no", r.created_at.slice(0, 10), statusOf(r.status).label, r.note ?? null].map(q).join(","))].join("\n");
}
