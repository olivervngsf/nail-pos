// Tech phone 2/5 · Trust + time (Dec 14, Oliver). The tech's ticket page saves every change on its own (no Update
// button): each add / remove / time nudge goes through the outbox, so it is kept on the phone with no internet and
// sent in order when it comes back. The page shows "Saving…" until the server has it, then "✓ Desk has it".
// Rules here are pure (tested in techTicket.test.ts); the page wires them up.
import { registerHandler } from "@/lib/offline/outbox";
import { rpc } from "@/lib/auth";

export type TechAdd = { ticket: string; line: string; service: string };
export type TechCustom = { ticket: string; line: string; name: string; cents: number; minutes: number };
export type TechRemove = { ticket: string; line: string };
export type TechEnd = { appt: string; end: string };

registerHandler("tech.add", async (i) => { const p = i.payload as TechAdd; await rpc("tech_add_service", { p_ticket: p.ticket, p_line: p.line, p_service: p.service }); });
registerHandler("tech.custom", async (i) => { const p = i.payload as TechCustom; await rpc("tech_add_custom", { p_ticket: p.ticket, p_line: p.line, p_name: p.name, p_cents: p.cents, p_minutes: p.minutes }); });
registerHandler("tech.remove", async (i) => { const p = i.payload as TechRemove; await rpc("tech_remove_line", { p_ticket: p.ticket, p_line: p.line }); });
registerHandler("tech.end", async (i) => { const p = i.payload as TechEnd; await rpc("tech_set_end", { p_appt: p.appt, p_end: p.end }); });

/** A custom service name needs 2+ letters (no more "1" for $3). Same rule as the database (_tech_name_ok). */
export const nameOk = (name: string) => {
  const n = name.trim();
  return n.length <= 60 && (n.match(/\p{L}/gu)?.length ?? 0) >= 2;
};

export type GLine = { id: string; name: string; cents: number; service_id?: string | null; pending?: boolean };
/** Same service twice = one row "Fill ×2" (the newest id first, so ✕ takes the last one off). */
export function groupLines<L extends GLine>(lines: L[]): { key: string; name: string; count: number; cents: number; ids: string[]; pending: boolean; first: L }[] {
  const out = new Map<string, { key: string; name: string; count: number; cents: number; ids: string[]; pending: boolean; first: L }>();
  for (const l of lines) {
    const key = `${l.service_id ?? ""}|${l.name}|${l.cents}`;
    const g = out.get(key);
    if (g) { g.count += 1; g.cents += Number(l.cents); g.ids.unshift(l.id); g.pending = g.pending || !!l.pending; }
    else out.set(key, { key, name: l.name, count: 1, cents: Number(l.cents), ids: [l.id], pending: !!l.pending, first: l });
  }
  return [...out.values()];
}

/** Already on the ticket under this tech? (asks first before a 2nd) */
export const alreadyOn = (lines: GLine[], s: { id: string; name: string }) => lines.some((l) => (l.service_id ? l.service_id === s.id : l.name === s.name));

const MIN = 60_000;
/** The earliest the booking may end: never before now, never under 15 min long. Rounded up to the minute. */
export const endFloor = (startMs: number, nowMs: number) => Math.max(startMs + 15 * MIN, Math.ceil(nowMs / MIN) * MIN);

/** −15 / +15 from the current end. null = not allowed (before now, or over 8h long). */
export function nudgeEnd(endMs: number, deltaMin: number, startMs: number, nowMs: number): number | null {
  const next = endMs + deltaMin * MIN;
  if (deltaMin < 0 && next < endFloor(startMs, nowMs)) return null;
  if (next > startMs + 8 * 60 * MIN) return null;
  return next;
}

/** A service added or removed moves the end by its minutes (same rule as the database's _tech_stretch). */
export function stretchEnd(endMs: number, deltaMin: number, startMs: number, nowMs: number): number {
  const next = endMs + deltaMin * MIN;
  return Math.max(next, startMs + 15 * MIN, deltaMin < 0 ? Math.floor(nowMs / MIN) * MIN : startMs);
}

/** Minutes the booking runs into the next client (0 = fine). The next booking never moves. */
export const clashMin = (endMs: number, next: { start: string } | null | undefined) =>
  next ? Math.max(0, Math.round((endMs - Date.parse(next.start)) / MIN)) : 0;
