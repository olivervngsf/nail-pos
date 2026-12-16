"use client";
// Check-in alert on screen (Dec 13): "Sara Lopez checked in · Deluxe spa pedicure · booked 10:00 AM" pinned at the top,
// with Got it (= seen, the desk sees "seen" on the calendar) and Open. Rings + buzzes once when it arrives (My alerts).
// Mounted once in AppProviders: on a person's own login (tech phone or owner/manager/desk computer) on app screens only.
// A shared salon device with no person signed in gets nothing here; its calendar + Live board already show "Checked in".
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/kit";
import { SMS_ON, getDevice, isSignedIn } from "@/lib/auth";
import { DEMO_DESK } from "@/lib/desk";
import { useMyAlerts, type StaffAlert } from "@/lib/checkinAlerts";
import { useAutoClose } from "@/lib/autoClose";
import { addBell } from "@/lib/bell";

// Alerts close by themselves after 8 s (Dec 15, Oliver). That is NOT "Got it": the server's seen (the desk's
// "Kim saw it") only comes from a tap. This device just stops showing it (kept 2 days).
const SHOWN = "nailpos.ciShown";
const shownList = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(SHOWN) || "{}") as Record<string, number>; } catch { return {}; } };
function markShown(id: string) {
  const s = shownList(); const old = Date.now() - 2 * 86400_000;
  for (const k of Object.keys(s)) if (s[k] < old) delete s[k];
  s[id] = Date.now();
  try { localStorage.setItem(SHOWN, JSON.stringify(s)); } catch { /* storage blocked */ }
}

// Where alerts show. Public pages (booking page, pay page, receipts, kiosk, login) never show them.
const APP = ["/t", "/today", "/calendar", "/checkout", "/clients", "/numbers", "/settings", "/me", "/close-day", "/payouts", "/earnings", "/gift-cards", "/desk"];
const onApp = (p: string) => APP.some((x) => p === x || p.startsWith(`${x}/`));

export default function CheckinAlerts() {
  const path = usePathname() ?? "";
  const [ok, setOk] = useState(false);
  const app = onApp(path);
  useEffect(() => {
    if (!app) return setOk(false);
    // Test copy: Kim's phone (tech app) only. Live: a signed-in person, not a device-only login (has no person = no rows anyway).
    if (!SMS_ON) return setOk(path.startsWith("/t"));
    void isSignedIn().then((s) => setOk(s && !(getDevice() && !path.startsWith("/t")))).catch(() => setOk(false));
  }, [app, path]);
  const { unseen: all, seen } = useMyAlerts(SMS_ON ? null : DEMO_DESK.staff[0].id, ok);
  const [, setTick] = useState(0);
  const gone = typeof window === "undefined" ? {} : shownList();
  const unseen = all.filter((a) => !gone[a.id]);
  if (!ok || !unseen.length) return null;
  const shown = unseen.slice(0, 3);
  return (
    <div className="ci-stack" data-testid="checkin-alerts" aria-live="polite">
      {shown.map((a) => <One key={a.id} a={a} tech={path.startsWith("/t")} onSeen={() => void seen([a.id])} onTimeUp={() => { markShown(a.id); setTick((n) => n + 1); }} />)}
      {unseen.length > 3 && <button type="button" className="btn sm ci-more" onClick={() => void seen(unseen.map((a) => a.id))}>{`+${unseen.length - 3}`}</button>}
    </div>
  );
}

function One({ a, tech, onSeen, onTimeUp }: { a: StaffAlert; tech: boolean; onSeen: () => void; onTimeUp: () => void }) {
  const t = useTranslations("checkin");
  const who = a.clientName || t("walkIn");
  const booked = a.startAt ? new Date(a.startAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
  const mins = Math.max(0, Math.round((Date.now() - new Date(a.at).getTime()) / 60000));
  const href = tech ? `/t/schedule?open=${a.apptId}` : `/calendar?view=day&appt=${a.apptId}`;
  const title = a.kind === "checkin_mine" ? t("mineTitle", { name: who }) : t("anyTitle", { name: who, tech: a.techName || t("anyone") });
  // In the Bell the moment it shows (Dec 16, Oliver); timing out = hidden here only, the desk's "seen" still needs a tap.
  useEffect(() => {
    addBell({ id: `checkin:${a.id}`, kind: "checkin", title, sub: [a.services, booked && t("booked", { time: booked })].filter(Boolean).join(" · "), href, at: a.at });
  }, [a.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const hold = useAutoClose(a.id, onTimeUp);
  return (
    <div className="ci-one" role="status" data-testid="checkin-alert" {...hold}>
      <span className="ci-ic" aria-hidden><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a6 6 0 00-6 6v4l-2 3h16l-2-3V9a6 6 0 00-6-6zM10 19a2 2 0 004 0" /></svg></span>
      <span className="ci-txt">
        <b>{title}</b>
        <span className="ci-sub">{[a.services, booked && t("booked", { time: booked }), mins ? t("ago", { n: mins }) : t("justNow")].filter(Boolean).join(" · ")}</span>
      </span>
      <span className="ci-acts">
        <Link className="btn sm" href={href} onClick={onSeen} data-testid="checkin-open">{t("open")}</Link>
        <Button size="sm" variant="primary" onClick={onSeen} data-testid="checkin-got">{t("gotIt")}</Button>
      </span>
    </div>
  );
}
