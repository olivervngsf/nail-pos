"use client";
// Shared element (#20, Dec 13): the thing you tapped grows into what it opens (a ticket card into the ticket, a client
// row into the client, a salon row into its page) instead of the screen just cutting over. Uses the browser's View
// Transitions (Chrome/Edge/Safari 18+); anywhere else, or with reduced motion, it simply opens.
// How: mark the tapped thing `data-share="<key>"` and the place it lands `data-share-to="<key>"` (same key, e.g.
// "ticket-<id>"), then open it through `shareGo(el, () => router.push(href))`. Timing = kit --t-slow + --ease-move
// (globals.css § "Shared element"). Same page (a side panel)? Same call with the state change: `shareGo(el, () => setSel(id))`.
// Motion library alternative inside one screen: `<m.div layoutId="client-<id>" transition={mt.move}>` on both ends.
import { flushSync } from "react-dom";
import { reducedMotion } from "./motion";

type VT = { finished: Promise<void> };
type Doc = Document & { startViewTransition?: (cb: () => Promise<void> | void) => VT };

const NAME = "shared";
const WAIT_MS = 450; // the page is frozen during the swap: never hold it longer than this

/** Find where it lands (a fresh element, not the one tapped), up to WAIT_MS. */
function landing(key: string, from: Element): Promise<HTMLElement | null> {
  const t0 = performance.now();
  return new Promise((done) => {
    const look = () => {
      const to = Array.from(document.querySelectorAll<HTMLElement>(`[data-share-to="${CSS.escape(key)}"]`)).find((x) => x !== from && x.isConnected);
      if (to) return done(to);
      if (performance.now() - t0 > WAIT_MS) return done(null);
      requestAnimationFrame(look);
    };
    look();
  });
}

/** Open something so the tapped element grows into it. `go` does the real work (router.push, setState). */
export function shareGo(from: HTMLElement | null | undefined, go: () => void) {
  const d = document as Doc;
  const key = from?.dataset.share;
  if (!from || !key || !d.startViewTransition || reducedMotion()) return go();
  from.style.setProperty("view-transition-name", NAME);
  let to: HTMLElement | null = null;
  const vt = d.startViewTransition(async () => {
    from.style.removeProperty("view-transition-name");
    flushSync(go);
    to = await landing(key, from);
    to?.style.setProperty("view-transition-name", NAME);
  });
  void vt.finished.finally(() => to?.style.removeProperty("view-transition-name"));
}
