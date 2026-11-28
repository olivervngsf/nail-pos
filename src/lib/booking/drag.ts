// Drag details on the day calendar (Live design): what the labels while dragging say, as plain facts.
// Moving / resizing a booking → dark label "→ 3:15 – 4:00 PM · Kim · overlaps!"; dragging empty time → "New booking";
// dragging a walk-in → floating card "Seat now with Kim" / "Book 3:15 PM with Kim" / "Drop on a tech column".

/** "45 min", "1h", "1h 15 min" (hours with no space, Oliver Nov 19). */
export function durParts(min: number): { h: number; m: number } {
  const n = Math.max(0, Math.round(min));
  return { h: Math.floor(n / 60), m: n % 60 };
}

type Span = { id: string; staffId?: string | null; start: number; end: number };

/** Does start–end on this tech's column hit another booking (the dragged one left out)? */
export function clashes(items: Span[], staffId: string | null, start: number, end: number, exceptId?: string): boolean {
  return items.some((x) => x.id !== exceptId && (x.staffId ?? null) === staffId && x.start < end && start < x.end);
}

/** A walk-in dropped at `start`: seat now (within 10 min of now, today) or book that later time. */
export const seatsNow = (start: number, nowMin: number, isToday: boolean) => isToday && start <= nowMin + 10;

/** Walk-in currently being dragged from the waitlist (dragover can't read the dragged data in every browser). */
let dragging: { id: string; name: string; minutes: number } | null = null;
export const setDraggingWalkIn = (w: typeof dragging) => { dragging = w; };
export const draggingWalkIn = () => dragging;

/** A 1×1 clear image, so the browser's own drag picture is hidden and our floating card shows instead. */
let clear: HTMLImageElement | null = null;
export function clearDragImage(): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  if (!clear) { clear = new Image(); clear.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"; }
  return clear;
}
