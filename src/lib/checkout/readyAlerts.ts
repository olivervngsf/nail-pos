// Ready to pay alerts (Dec 14): pure rules for the desk pop-up (src/components/ReadyAlerts.tsx). Tested.
export type ReadyRow = { id: string; number: number; client: string; cents: number; at: string; by: string; apptId: string | null };

/** Seen key = ticket + when it was finished, so a ticket the desk reopened and the tech finished again rings again. */
export const keyOf = (r: ReadyRow) => `${r.id}@${r.at}`;

/** Which finished tickets still need the desk's eye (not seen on this device), oldest finish first. */
export function unseenReady(rows: ReadyRow[], seen: Record<string, string>): ReadyRow[] {
  return rows.filter((r) => !seen[keyOf(r)]).sort((a, b) => a.at.localeCompare(b.at));
}
