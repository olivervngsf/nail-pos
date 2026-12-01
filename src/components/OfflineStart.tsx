"use client";
// Offline start: registers public/sw.js so the app can OPEN with no internet (not just keep working),
// then asks it to keep the main screens ready on this device. Production builds only.
import { useEffect } from "react";

// Main screens kept ready on every device (other screens are kept once they are opened).
export const WARM_ROUTES = [
  "/", "/today", "/checkout", "/calendar", "/clients", "/close-day", "/payouts", "/earnings", "/numbers", "/gift-cards",
  "/clock", "/settings", "/me", "/me/more", "/t", "/t/schedule", "/t/book", "/t/earnings", "/t/me",
];
const WARM_KEY = "nailpos.swWarm";
const WARM_EVERY_MS = 30 * 60 * 1000;

export default function OfflineStart() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let gone = false;
    const warm = (sw: ServiceWorker | null) => {
      if (!sw || !navigator.onLine) return;
      try {
        const last = Number(localStorage.getItem(WARM_KEY) || 0);
        if (Date.now() - last < WARM_EVERY_MS) return;
        localStorage.setItem(WARM_KEY, String(Date.now()));
      } catch {
        /* storage blocked: warm anyway */
      }
      sw.postMessage({ type: "warm", routes: WARM_ROUTES });
    };
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => { if (!gone) warm(reg.active); })
      .catch(() => { /* not allowed here (private window, in-app browser): app still works online */ });
    return () => { gone = true; };
  }, []);
  return null;
}
