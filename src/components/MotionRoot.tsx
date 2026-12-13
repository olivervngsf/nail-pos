"use client";
// One place that sets up the Motion library for the whole app (see src/lib/motionTokens.ts for the rules):
// small feature set first (LazyMotion strict = `motion.*` is refused, use `m.*`); the full set (layout + layoutId
// shared moves, drag) loads in the background after the first paint, so it never slows a screen opening.
// Kit timing by default, and the device's "reduce motion" setting turns movement off (opacity only).
import { LazyMotion, MotionConfig } from "motion/react";
import { mt } from "@/lib/motionTokens";

const features = () => import("@/lib/motionFeatures").then((f) => f.default);

export default function MotionRoot({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion="user" transition={mt.mid}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
