// Calendar refresh = only what changed (speed fix B1, Dec 17 load test). Pure rules, tested in pullSince.test.ts.

/** Full re-read at most this often; in between only what changed (speed fix B1, Dec 17). */
export const FULL_PULL_MS = 5 * 60_000;
/** Ask a little further back than the last answer, so a save that was still finishing is never missed. */
export const OVERLAP_MS = 30_000;

/** What to ask the server: null = everything, else "changed since" this time. Pure, tested. */
export function sinceFor(c: { at: string; full: number } | undefined, now: number): string | null {
  if (!c || now - c.full >= FULL_PULL_MS) return null;
  return new Date(Date.parse(c.at) - OVERLAP_MS).toISOString();
}
