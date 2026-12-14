// Motion tokens for JS animation (Motion library, motion.dev, npm `motion`, and plain el.animate()). The SAME speeds,
// curves and rules as kit.css, so a JS animation and a CSS one feel alike. kit.css wins: change a token there first,
// then here (`motionTokens.test.ts` fails if they drift).
// Rules: import from "motion/react" only `m`, `AnimatePresence`, hooks; never `motion.div` (the app loads
// a small feature set through LazyMotion in `MotionRoot`; `motion.*` would pull the whole library and throws in strict mode).
// Never a raw duration or curve in a screen: use `mt.*` / `fx.*` below (JS) or the kit.css vars (CSS).
// Reduced motion = no movement (MotionRoot sets reducedMotion="user"; CSS turns every animation off).
// The 16 motion rules (Dec 13, Oliver) and where each lives: DESIGN.md § Motion.
import type { Transition } from "motion/react";

type Curve = [number, number, number, number];

/** Seconds (Motion uses seconds; kit.css uses ms). */
export const DUR = { fast: 0.14, mid: 0.22, slow: 0.36, out: 0.18, outSlow: 0.24, pulse: 0.7, count: 0.6 } as const;

/** cubic-bezier points, same as kit.css --ease (enter = ease-out), --ease-exit (leave), --ease-move (ease-in-out, things moving). */
export const EASE = {
  enter: [0.2, 0.8, 0.2, 1] as Curve,
  exit: [0.4, 0, 0.9, 0.5] as Curve,
  move: [0.45, 0, 0.55, 1] as Curve,
} as const;

/** kit.css --press / --pop-from / --stagger (seconds). */
export const PRESS = 0.97;
export const POP_FROM = 0.95;
export const STAGGER = 0.03;

/** Same, for plain `el.animate()` (ms + CSS curve strings). */
export const ms = (s: number) => Math.round(s * 1000);
export const css = (c: Curve) => `cubic-bezier(${c.join(",")})`;
export const CSS_EASE = { enter: css(EASE.enter), exit: css(EASE.exit), move: css(EASE.move) } as const;

/** Ready-made transitions. Enter uses the soft stop; leave is quicker; moves ease in and out. No springs = no bounce. */
export const mt = {
  fast: { duration: DUR.fast, ease: EASE.enter } satisfies Transition, // press, hover, colour
  mid: { duration: DUR.mid, ease: EASE.enter } satisfies Transition, // pop-ups, toggles
  slow: { duration: DUR.slow, ease: EASE.enter } satisfies Transition, // drawers, sheets, pages
  out: { duration: DUR.out, ease: EASE.exit } satisfies Transition, // small things leaving
  outSlow: { duration: DUR.outSlow, ease: EASE.exit } satisfies Transition, // drawers, sheets leaving
  move: { duration: DUR.slow, ease: EASE.move } satisfies Transition, // something moving across the screen (layout, shared element)
} as const;

/** Common enter/leave looks (match kit.css fadeIn / fadeUp / popIn and the .lv-* exits). Spread on an `m.*` element
 *  inside `AnimatePresence`: `<m.div {...fx.fadeUp} />`. */
export const fx = {
  fade: { initial: { opacity: 0 }, animate: { opacity: 1, transition: mt.slow }, exit: { opacity: 0, transition: mt.outSlow } },
  fadeUp: { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0, transition: mt.slow }, exit: { opacity: 0, y: 8, transition: mt.outSlow } },
  pop: { initial: { opacity: 0, scale: POP_FROM }, animate: { opacity: 1, scale: 1, transition: mt.mid }, exit: { opacity: 0, scale: POP_FROM, transition: mt.out } },
  /** One state handing over to the next (steps, views): both on screen for a moment, the old one quicker. */
  swapState: { initial: { opacity: 0 }, animate: { opacity: 1, transition: mt.mid }, exit: { opacity: 0, transition: mt.out } },
  /** An icon changing (Save → ✓, check-in → in chair → paid): crossfade with a little blur. */
  swapIcon: {
    initial: { opacity: 0, scale: 0.6, filter: "blur(3px)" },
    animate: { opacity: 1, scale: 1, filter: "blur(0px)", transition: mt.mid },
    exit: { opacity: 0, scale: 0.6, filter: "blur(3px)", transition: mt.out },
  },
} as const;
