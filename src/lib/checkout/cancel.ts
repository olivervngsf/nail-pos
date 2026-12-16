// Cancel a ticket (Dec 15, Oliver picked C). ONE rule for every screen:
// Start = tech or desk · Finish = tech or desk · Cancel + Reopen = front desk only (with a reason; the owner is told).
// A tech may undo their own Start for 5 minutes while nothing was added (wrong client); after that they ask the desk.

/** Reasons, same keys as the database (_cancel_reason_ok). "other" needs a note. */
export const CANCEL_REASONS = ["client_left", "other_tech", "mistake", "duplicate", "other"] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];
export const isCancelReason = (r: string): r is CancelReason => (CANCEL_REASONS as readonly string[]).includes(r);

/** Undo window for the tech's own Start (same as tech_undo_start on the server). */
export const UNDO_START_MS = 5 * 60 * 1000;

/** Can this ticket still be canceled with a note? "other" needs one. */
export function cancelReady(reason: string, note: string): boolean {
  if (!isCancelReason(reason)) return false;
  return reason !== "other" || note.trim().length > 0;
}

/** Seconds left on the tech's undo of a wrong Start; 0 = gone (too late, someone added a service, or not theirs). */
export function undoLeft(t: { createdAt: string; startedByMe: boolean; added: boolean; open: boolean }, now: number): number {
  if (!t.open || !t.startedByMe || t.added) return 0;
  const left = new Date(t.createdAt).getTime() + UNDO_START_MS - now;
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

/** "4:05" for the undo countdown. */
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
