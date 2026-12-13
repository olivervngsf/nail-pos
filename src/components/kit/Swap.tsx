"use client";
// Kit Swap (#16, Dec 13): one state hands over to the next (booking steps, Day / Week / Month) with both on the same
// spot for a moment: the new one fades in while the old one fades out, quicker. `k` = which state shows now.
// The leaving copy is inert + hidden from screen readers, so nothing in it can be tapped or found.
// Reduced motion (and Playwright, which runs reduced): a plain swap, no copy.
import { AnimatePresence, m, useIsPresent, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { fx } from "@/lib/motionTokens";

function Part({ children, className }: { children: ReactNode; className?: string }) {
  const here = useIsPresent();
  return <m.div className={className} {...fx.swapState} inert={!here} aria-hidden={here ? undefined : true}>{children}</m.div>;
}

export function Swap({ k, children, className, partClassName }: { k: string; children: ReactNode; className?: string; partClassName?: string }) {
  const still = useReducedMotion();
  if (still) return <div className={`swap${className ? ` ${className}` : ""}`}><div className={partClassName}>{children}</div></div>;
  return (
    <div className={`swap${className ? ` ${className}` : ""}`}>
      <AnimatePresence initial={false}>
        <Part key={k} className={partClassName}>{children}</Part>
      </AnimatePresence>
    </div>
  );
}
