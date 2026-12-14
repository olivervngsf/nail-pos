// When to reload into a new version (Dec 14): salon iPads and tech phones stay open all day, and an open tab keeps
// running the old code until a full reload. Rules here (tested); the watcher is src/components/AppUpdate.tsx.

export const UPDATE = { checkMs: 5 * 60_000, idleMs: 60_000 } as const;

/** A newer version is live (never on local/dev builds or when the server didn't answer). */
export function isNewer(running: string, live: string | null | undefined) {
  return !!live && running !== "dev" && live !== "dev" && live !== running;
}

/** Safe to reload now: nobody touched the screen for a minute, no window or drawer is open, no field has focus. */
export function safeToReload(idleFor: number, overlayOpen: boolean, typing: boolean) {
  return idleFor >= UPDATE.idleMs && !overlayOpen && !typing;
}
