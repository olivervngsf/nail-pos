"use client";
// A salon device tells the server "I'm on" every few minutes while its screen is showing (device_ping → devices.last_seen),
// so Founder Admin and Settings → Devices show a tablet that is on but idle as on, not "last used 2 days ago".
// Each beat also sends speed counts (src/lib/vitals.ts → vitals_report) for Founder Admin's Speed check. Nothing to see. Skips: not a salon device, test version, offline, screen hidden. A miss is fine: the next beat catches up.
import { useEffect } from "react";
import { SMS_ON, getDevice, rpc } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase/client";
import { giveBack, startVitals, takeVitals } from "@/lib/vitals";
import { giveBackSpeed, takeSpeed } from "@/lib/speed";

export const BEAT_MS = 4 * 60_000;
export const SPEED_MS = 5 * 60_000; // one speed report per screen every 5 minutes

export default function DeviceBeat() {
  useEffect(() => {
    if (!SMS_ON || !getSupabase()) return;
    startVitals();
    const beat = () => {
      const d = getDevice();
      if (!d || document.visibilityState !== "visible" || !navigator.onLine) return;
      void rpc("device_ping", { p_device: d.id }).catch(() => { /* offline or signed out: try again next time */ });
      // Speed for Founder Admin: page-load counts since the last beat (kept for the next beat if sending fails).
      const v = takeVitals();
      if (v) void rpc("vitals_report", { p_device: d.id, p_loads: v.loads, p_load_ms: v.loadMs, p_slow: v.slow, p_errors: v.errors, p_last_error: v.lastError })
        .catch(() => giveBack(v));
    };
    // Tap speed for Founder Admin → Speed: every signed-in screen (salon devices, owner logins, tech phones) sends the
    // timings of its own server calls (src/lib/speed.ts). Signed out = speed_report refuses; samples are dropped.
    const speed = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const jobs = takeSpeed();
      if (!jobs) return;
      let salon: string | null = getDevice()?.salonId ?? null;
      if (!salon) try { salon = localStorage.getItem("nailpos.salon"); } catch { /* private mode */ }
      void getSupabase()?.rpc("speed_report", { p_salon: salon, p_jobs: jobs }).then(({ error }) => { if (error && !/permission|JWT|not signed/i.test(error.message)) giveBackSpeed(jobs); });
    };
    beat();
    const h = setInterval(beat, BEAT_MS);
    const hs = setInterval(speed, SPEED_MS);
    document.addEventListener("visibilitychange", beat);
    window.addEventListener("online", beat);
    return () => { clearInterval(h); clearInterval(hs); document.removeEventListener("visibilitychange", beat); window.removeEventListener("online", beat); };
  }, []);
  return null;
}
