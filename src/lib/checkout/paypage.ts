// Client pay page (pay link / QR): the two layouts an owner can pick, and the tip maths both the page and the server use.
import { splitCents } from "@/lib/money";

/** "receipt" = bill first, then tip. "quick" = everything in one card. */
export type PayLayout = "receipt" | "quick";
export const PAY_LAYOUTS: PayLayout[] = ["receipt", "quick"];
export const asLayout = (v: unknown): PayLayout => (v === "quick" ? "quick" : "receipt");

/** How one tip is shared when two or more techs worked on the ticket. */
export type TipSplit = "service" | "even";
export const asSplit = (v: unknown): TipSplit => (v === "even" ? "even" : "service");

/** One service on the pay page: what, who (first name only), how much. */
export type PayLine = { name: string; tech: string | null; cents: number };
/** One tech on the ticket with the total of their services. */
export type PayTech = { name: string; cents: number };

/** First name only: the pay page is public, so never a last name. */
export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";

/** Service lines → techs in ticket order, each with their service total. `key` tells two people apart (same first name). */
export function techTotals<K>(lines: { key: K | null; name: string; cents: number }[]): { key: K; name: string; cents: number }[] {
  const out: { key: K; name: string; cents: number }[] = [];
  for (const l of lines) {
    if (l.key == null) continue;
    const hit = out.find((t) => t.key === l.key);
    if (hit) hit.cents += l.cents; else out.push({ key: l.key, name: l.name, cents: l.cents });
  }
  return out;
}

/** Who gets how much of the tip. Same rule on the page and on the server, so the client sees what the tech gets. */
export function tipShares(tipCents: number, techCents: number[], split: TipSplit): number[] {
  if (!techCents.length) return [];
  if (tipCents <= 0) return techCents.map(() => 0);
  return splitCents(tipCents, techCents.map((c) => (split === "even" ? 1 : c || 1)));
}

/** "Vy" · "Kim and Vy" · null when there is nobody or more than two (the page then says "your nail techs"). */
export function techNames(techs: PayTech[], and: string): string | null {
  const names = techs.map((t) => t.name).filter(Boolean);
  if (names.length !== techs.length || !names.length || names.length > 2) return null;
  return names.join(` ${and} `);
}

/** Extra quick amounts a client can add for one tech, on top of the shared tip. */
export const EXTRA_AMOUNTS = [500, 1000, 2000];

/** Clean extras: one whole-cent amount ≥ 0 per tech, in tech order. */
export const cleanExtras = (extras: unknown, n: number): number[] =>
  Array.from({ length: n }, (_, i) => { const v = Array.isArray(extras) ? Number(extras[i]) : 0; return Number.isFinite(v) && v > 0 ? Math.round(v) : 0; });

/** What each tech gets: their part of the shared tip + any extra the client gave just to them. */
export function tipParts(sharedCents: number, techCents: number[], split: TipSplit, extras: number[] = []): number[] {
  const ex = cleanExtras(extras, techCents.length);
  const base = tipShares(sharedCents, techCents, split);
  return techCents.map((_, i) => (base[i] ?? 0) + ex[i]);
}

/** Server side: Stripe gives the whole tip; extras come off first (each to its tech), the rest is shared.
 *  If Stripe took less than the extras (never expected), the whole tip is shared the normal way so no cent is lost. */
export function settleTips(tipCents: number, techCents: number[], split: TipSplit, extras: number[] = []): number[] {
  const ex = cleanExtras(extras, techCents.length);
  const sum = ex.reduce((a, b) => a + b, 0);
  if (sum > tipCents) return tipShares(tipCents, techCents, split);
  return tipParts(tipCents - sum, techCents, split, ex);
}
