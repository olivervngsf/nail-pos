"use client";
// Keep every open screen on the newest version (Dec 14: a tech tab opened before an update never heard the live
// bell). Asks /api/version every 5 min, on screen-back and back online; when a new version is live it reloads:
// straight away when the screen comes back into view, else once nobody has touched it for a minute and no
// window, drawer or field is open. Work saved on the device (outbox) survives a reload. Production only.
import { useEffect } from "react";
import { isNewer, safeToReload, UPDATE } from "@/lib/appUpdate";

const RUNNING = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
const OVERLAYS = ".drawer, .dlg-panel, .set-win, [role='dialog']";

export default function AppUpdate() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || RUNNING === "dev") return;
    let pending = false, last = Date.now();
    const touch = () => { last = Date.now(); };
    const reload = () => { if (navigator.onLine) location.reload(); };
    const check = async () => {
      if (pending || !navigator.onLine) return;
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const { v } = (await r.json()) as { v?: string };
        if (isNewer(RUNNING, v)) pending = true;
      } catch { /* offline: try later */ }
    };
    const onShow = () => { if (document.visibilityState !== "visible") return; if (pending) reload(); else void check(); };
    const tick = () => {
      if (!pending) return;
      const typing = !!document.activeElement?.matches("input, textarea, select, [contenteditable='true']");
      if (safeToReload(Date.now() - last, !!document.querySelector(OVERLAYS), typing)) reload();
    };
    void check();
    const c = setInterval(() => void check(), UPDATE.checkMs);
    const i = setInterval(tick, 10_000);
    const evs = ["pointerdown", "keydown", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("online", onShow);
    return () => {
      clearInterval(c); clearInterval(i);
      evs.forEach((e) => window.removeEventListener(e, touch));
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("online", onShow);
    };
  }, []);
  return null;
}
