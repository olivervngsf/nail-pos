// ONE icon per salon event (Oliver, Dec 15): the same picture + colour everywhere a check-in,
// a finished ticket, a payment, a booking, a cancel or an owner alert shows (Activity, pop-ups,
// Today board, booking drawer, calendar Show pills, Checkout tags). Never a plain ✓ for these.
export type EventKind = "here" | "fin" | "paid" | "book" | "move" | "cxl" | "warn";

export const EVENT_PATHS: Record<EventKind, string> = {
  here: "M12 2.5a2.5 2.5 0 110 5 2.5 2.5 0 010-5zM12 8v6M8 22l4-8 4 8M7 11h10", // person standing = checked in
  fin: "M7 3h10v18l-2-1.5L12 21l-3-1.5L7 21zM10 8h4M10 12h4", // ticket = finished, ready to pay
  paid: "M12 2v20M17 6H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6", // $ = paid
  book: "M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5", // calendar + = booked
  move: "M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM3 10h18M8 3v4M16 3v4M8 15.5h8M13.5 13l2.5 2.5-2.5 2.5", // calendar → = moved
  cxl: "M18 6L6 18M6 6l12 12", // ✕ = cancelled
  warn: "M12 3l9 16H3zM12 10v4M12 17h.01", // ! = owner alert
};

/** size: "md" 36px circle (lists, pop-ups) · "sm" 22px (tags, steps, pills) · "glyph" = icon only, no circle. */
export function EventIcon({ kind, size = "md", className, label }: { kind: EventKind; size?: "md" | "sm" | "glyph"; className?: string; label?: string }) {
  return (
    <span className={["ev", `ev-${kind}`, `ev-${size}`, className].filter(Boolean).join(" ")} data-icon={kind}
      role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg viewBox="0 0 24 24"><path d={EVENT_PATHS[kind]} /></svg>
    </span>
  );
}
