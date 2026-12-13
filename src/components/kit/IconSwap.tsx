"use client";
// Kit IconSwap (#18, Dec 13): when an icon changes (Save → ✓, a status mark, check-in → in chair → paid) the old one
// fades + blurs out while the new one fades + sharpens in, on the same spot. `k` = what the icon means right now;
// a new `k` plays the swap, the first show doesn't. Reduced motion: opacity only (MotionRoot).
import { AnimatePresence, m } from "motion/react";
import type { ReactNode } from "react";
import { fx } from "@/lib/motionTokens";

export function IconSwap({ k, children, className }: { k: string; children: ReactNode; className?: string }) {
  return (
    <span className={`icon-swap${className ? ` ${className}` : ""}`}>
      <AnimatePresence initial={false}>
        <m.span key={k} style={{ display: "inline-flex" }} {...fx.swapIcon}>{children}</m.span>
      </AnimatePresence>
    </span>
  );
}
