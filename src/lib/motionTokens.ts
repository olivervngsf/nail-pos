// Motion library (motion.dev, npm `motion`) settings. The SAME 3 speeds + 2 curves as kit.css (Nov 26 motion tokens),
// so a JS animation and a CSS one feel alike. kit.css wins: change a token there first, then here
// (`motionTokens.test.ts` fails if they drift).
// Rules: import from "motion/react" only `m`, `AnimatePresence`, hooks; never `motion.div` (the app loads
// a small feature set through LazyMotion in `MotionRoot`; `motion.*` would pull the whole library and throws in strict mode).
// Never a raw duration or curve in a screen: use `mt.*` below. Reduced motion = instant (MotionRoot sets reducedMotion="user").
import type { Transition } from "motion/react";

/** Seconds (Motion uses seconds; kit.css uses ms). */
export const DUR = { fast: 0.14, mid: 0.22, slow: 0.36, out: 0.18, outSlow: 0.24 } as const;

/** cubic-bezier points, same as kit.css --ease / --ease-exit. */
export const EASE = {
  enter: [0.2, 0.8, 0.2, 1] as [number, number, number, number],
  exit: [0.4, 0, 0.9, 0.5] as [number, number, number, number],
} as const;

/** Ready-made transitions. Enter uses the soft stop; leave is quicker. */
export const mt = {
  fast: { duration: DUR.fast, ease: EASE.enter } satisfies Transition, // press, hover, colour
  mid: { duration: DUR.mid, ease: EASE.enter } satisfies Transition, // pop-ups, toggles
  slow: { duration: DUR.slow, ease: EASE.enter } satisfies Transition, // drawers, sheets, pages
  out: { duration: DUR.out, ease: EASE.exit } satisfies Transition, // small things leaving
  outSlow: { duration: DUR.outSlow, ease: EASE.exit } satisfies Transition, // drawers, sheets leaving
} as const;

/** Common enter/leave looks (match kit.css fadeIn / fadeUp / pop and the .lv-* exits). Spread on an `m.*` element
 *  inside `AnimatePresence`: `<m.div {...fx.fadeUp} />`. */
export const fx = {
  fade: { initial: { opacity: 0 }, animate: { opacity: 1, transition: mt.slow }, exit: { opacity: 0, transition: mt.outSlow } },
  fadeUp: { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0, transition: mt.slow }, exit: { opacity: 0, y: 8, transition: mt.outSlow } },
  pop: { initial: { opacity: 0, scale: 0.96 }, animate: { opacity: 1, scale: 1, transition: mt.mid }, exit: { opacity: 0, scale: 0.96, transition: mt.out } },
} as const;
