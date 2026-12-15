/**
 * F3 "Back goes where I came from" (DESIGN.md), one rule for the desk and the tech phone.
 * The page that opens a ticket passes its own address in the link (`?from=/calendar?view=day&d=…`),
 * never guessed later. The ticket's back button and its "Back to …" button read it here.
 * Short keys from the tech phone (`from=cal&d=…`) work too.
 */

export type Place = "calendar" | "today" | "clients" | "checkout" | "closeDay" | "numbers" | "home";
export type Area = "desk" | "tech";
export type Back = { href: string; place: Place };

type Params = { get(name: string): string | null };

/** First path part → the place word shown on the button. Order matters only for /t (tech). */
const DESK: [prefix: string, place: Place][] = [
  ["/calendar", "calendar"], ["/today", "today"], ["/desk", "today"], ["/clients", "clients"],
  ["/close-day", "closeDay"], ["/numbers", "numbers"], ["/checkout", "checkout"],
];
const TECH: [prefix: string, place: Place][] = [["/t/schedule", "calendar"], ["/t/clients", "clients"], ["/t", "home"]];

const DEFAULT: Record<Area, Back> = { desk: { href: "/checkout", place: "checkout" }, tech: { href: "/t", place: "home" } };

/** Only our own pages: starts with one "/", no scheme, no "//" (never an open redirect). */
export function safePath(p: string | null | undefined): string | null {
  if (!p || p[0] !== "/" || p.startsWith("//") || p.includes("\\") || /[\u0000-\u001f]/.test(p)) return null;
  return p;
}

const startsAt = (path: string, prefix: string) => path === prefix || path.startsWith(prefix + "/") || path.startsWith(prefix + "?");

/** Where Back goes + which word it says. Unknown or missing origin = the area's home (desk: Checkout, tech: Home). */
export function backOf(params: Params | null | undefined, area: Area = "desk"): Back {
  const raw = params?.get("from") ?? null;
  if (raw === "cal") { // tech phone short form
    const d = params?.get("d");
    return area === "tech"
      ? { href: `/t/schedule${d ? `?d=${encodeURIComponent(d)}` : ""}`, place: "calendar" }
      : { href: `/calendar${d ? `?view=day&d=${encodeURIComponent(d)}` : ""}`, place: "calendar" };
  }
  const path = safePath(raw);
  if (!path) return DEFAULT[area];
  const hit = (area === "tech" ? TECH : DESK).find(([p]) => startsAt(path, p));
  if (!hit) return DEFAULT[area];
  // A ticket page is never a place to go back to (it would loop): fall back to the list.
  if (hit[1] === "checkout" && /^\/checkout\/[^/?]+/.test(path)) return DEFAULT[area];
  return { href: path, place: hit[1] };
}

/** `?from=` value for a link opened from `here` (pathname + search). */
export function fromParam(here: string): string {
  return `from=${encodeURIComponent(here)}`;
}

/** Add the origin to a link. `here` defaults to the current address in the browser. */
export function withFrom(href: string, here?: string): string {
  const at = here ?? (typeof window === "undefined" ? "" : window.location.pathname + window.location.search);
  if (!safePath(at)) return href;
  return `${href}${href.includes("?") ? "&" : "?"}${fromParam(at)}`;
}

/** Keep the same origin when moving on from one ticket to the next (New ticket on the paid screen). */
export function keepFrom(href: string, params: Params | null | undefined): string {
  const raw = params?.get("from");
  if (!raw) return href;
  const extra = raw === "cal" && params?.get("d") ? `&d=${encodeURIComponent(params.get("d")!)}` : "";
  return `${href}${href.includes("?") ? "&" : "?"}from=${encodeURIComponent(raw)}${extra}`;
}
