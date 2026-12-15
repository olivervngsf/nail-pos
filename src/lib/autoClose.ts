"use client";
// Alerts close by themselves (Dec 15, Oliver: "It should automatically close by itself"). One rule for every alert
// pop-up (Ready to pay, Client checked in, tech New booking): on screen ALERT_MS, then it slides out (motion.ts LEAVERS).
// The clock pauses while a mouse is over it, a finger is on it or a button inside has focus, and starts again after.
// Closing by itself never counts as "Got it": what the alert is about stays where it lives (calendar block, Checkout
// badge, Today board, tech Home), so nothing is lost.
import { useEffect, useRef } from "react";

export const ALERT_MS = 8000;

/** Time left after `ran` ms of an `ms` clock (never below 0). */
export const leftAfter = (ms: number, ran: number) => Math.max(0, ms - Math.max(0, ran));

/**
 * Starts the clock when `key` shows (a new key = a new clock) and calls `onDone` when it runs out.
 * Spread the returned handlers on the alert's box so hover / touch / focus pause it.
 */
export function useAutoClose(key: string | null, onDone: () => void, ms = ALERT_MS) {
  const done = useRef(onDone);
  done.current = onDone;
  const st = useRef({ left: ms, since: 0, timer: 0 as ReturnType<typeof setTimeout> | 0, paused: false });

  const run = () => {
    const s = st.current;
    if (s.timer) clearTimeout(s.timer);
    s.since = Date.now();
    s.timer = setTimeout(() => { s.timer = 0; done.current(); }, s.left);
  };
  const pause = () => {
    const s = st.current;
    if (s.paused || !s.timer) return;
    s.paused = true;
    clearTimeout(s.timer); s.timer = 0;
    s.left = leftAfter(s.left, Date.now() - s.since);
  };
  const resume = () => {
    const s = st.current;
    if (!s.paused) return;
    s.paused = false;
    run();
  };

  useEffect(() => {
    if (!key) return;
    const s = st.current;
    s.left = ms; s.paused = false;
    run();
    return () => { if (s.timer) clearTimeout(s.timer); s.timer = 0; };
  }, [key, ms]);

  return {
    onPointerEnter: pause, onPointerLeave: resume,
    onPointerDown: pause, onPointerUp: resume, onPointerCancel: resume,
    onFocus: pause, onBlur: resume,
  };
}
