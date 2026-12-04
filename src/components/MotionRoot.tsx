"use client";
// One place that sets up the Motion library for the whole app (see src/lib/motionTokens.ts for the rules):
// small feature set only (LazyMotion + domAnimation, strict = `motion.*` is refused, use `m.*`),
// kit timing by default, and the device's "reduce motion" setting turns movement off (opacity only).
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { mt } from "@/lib/motionTokens";

export default function MotionRoot({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={mt.mid}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
