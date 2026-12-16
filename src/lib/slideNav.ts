"use client";
// Slide between pages on the tech phone (Dec 15, Oliver: "I thought it will slide in and slide out"): opening a
// detail (a ticket from Earnings / Home / Calendar) slides it in from the right; its Back slides it out to the right
// and the list comes back from the left, like an iPhone app. Browser View Transitions (Chrome/Edge/Safari 18+);
// anywhere else, or with reduced motion, it simply opens. Timing = kit --t-slow + --ease-move (globals.css § "Slide").
import { reducedMotion } from "./motion";

type VT = { finished: Promise<void> };
type Doc = Document & { startViewTransition?: (cb: () => Promise<void> | void) => VT };
const WAIT_MS = 400; // never freeze the screen longer than this while the next page draws

/** Wait until the address changed (the next page or its loading shape is on screen), or give up after WAIT_MS.
 *  Never waits for data: the waiting shape slides in and fills in place, like an iPhone app. */
function landed(from: string): Promise<void> {
  const t0 = performance.now();
  return new Promise((done) => {
    const look = () => {
      const moved = location.pathname + location.search !== from;
      // setTimeout, never requestAnimationFrame: the browser pauses frames while a view transition waits for
      // this callback, so a frame-based wait never ran and Chrome gave up after 4 s (Dec 16, Oliver's video).
      if (moved || performance.now() - t0 > WAIT_MS) return done();
      setTimeout(look, 16);
    };
    look();
  });
}

/** `dir` "in" = open a detail (slides in from the right); "out" = Back (slides away to the right). */
export function slideGo(dir: "in" | "out", go: () => void) {
  const d = document as Doc;
  if (!d.startViewTransition || reducedMotion()) return go();
  const root = document.documentElement;
  const from = location.pathname + location.search;
  root.dataset.slide = dir;
  const vt = d.startViewTransition(async () => { go(); await landed(from); });
  void vt.finished.finally(() => { delete root.dataset.slide; });
}
