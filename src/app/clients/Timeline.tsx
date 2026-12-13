"use client";
// Client timeline (design "Twenty CRM ideas" B + B2): one list of what happened, grouped Today · Coming up · Last week ·
// months. Shared by the side panel (B, no row actions) and the full page (B2: Resend receipt, Open booking).
import { useEffect, useMemo } from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { DEMO_DESK } from "@/lib/desk";
import { pullAppts, useAppts } from "@/lib/booking/appts";
import { setLive } from "@/lib/checkout/store";
import { dayKey } from "@/lib/booking/grid";
import { receiptCode } from "@/lib/receipt-code";
import { isClientAppt, localDay, sections, type TLEvent } from "@/lib/clientTimeline";
import type { Profile, Visit, Who } from "@/lib/clients";
import { $ } from "./ClientParts";

const DAY = 86400000;

/** Staff names by id from the desk copy on this device (test copy = sample staff). */
export function useStaffName(who: Who) {
  return useMemo(() => {
    let staff = who.mode === "demo" ? DEMO_DESK.staff : [];
    if (who.mode === "live") try { staff = JSON.parse(localStorage.getItem(`nailpos.desk.${who.salonId}`) ?? "null")?.staff ?? []; } catch { /* none */ }
    return (id?: string | null) => (id ? staff.find((s) => s.id === id)?.name ?? "" : "");
  }, [who]);
}

/** This client's bookings from the device copy (works offline); online, the next 4 months are pulled in first. */
export function useClientAppts(who: Who, p: Pick<Profile, "id" | "phone">) {
  const [from, to] = useMemo(() => { const n = Date.now(); return [new Date(n - 400 * DAY).toISOString(), new Date(n + 365 * DAY).toISOString()]; }, []);
  useEffect(() => {
    setLive(who.mode === "live");
    if (who.mode !== "live") return;
    const n = Date.now();
    void pullAppts(who.salonId, new Date(n - 2 * DAY).toISOString(), new Date(n + 120 * DAY).toISOString()).catch(() => { /* offline: device copy */ });
  }, [who]);
  const all = useAppts(who.salonId, from, to);
  return useMemo(() => all.filter((a) => isClientAppt(a, p)), [all, p]);
}

const ICON: Record<TLEvent["kind"], string> = { paid: "$", refund: "↺", booked: "B", here: "✓", noshow: "✕", canceled: "✕", note: "N", care: "!", gift: "G", photo: "P", joined: "+" };
const SOURCES = new Set(["google", "web", "website", "instagram", "qr", "text", "phone", "desk", "walk_in", "kiosk", "staff", "staff_phone"]);
const staffOf = (v: Visit) => [...new Set((v.services ?? []).map((s) => s.staff).filter(Boolean))].join(", ");

export function TimelineList({ who, events, actions, emptyText }: { who: Who; events: TLEvent[]; actions?: boolean; emptyText?: string }) {
  const t = useTranslations("clientPanel");
  const tc = useTranslations("clients");
  const f = useFormatter();
  const name = useStaffName(who);
  const secs = sections(events);
  const today = localDay(new Date().toISOString());
  const when = (iso: string) => localDay(iso) === today ? f.dateTime(new Date(iso), { timeStyle: "short" })
    : f.dateTime(new Date(iso), { month: "short", day: "numeric", ...(new Date(iso).getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
  const head = (s: (typeof secs)[number]) => s.key === "month"
    ? f.dateTime(new Date(`${s.month}-15T12:00:00`), { month: "long", ...(s.month!.slice(0, 4) !== String(new Date().getFullYear()) ? { year: "numeric" } : {}) })
    : t(`sec_${s.key}`);
  const how = (v: Visit) => (v.payments ?? []).map((m) => m.method === "cash" ? tc("pCash") : m.method === "gift_card" ? tc("pGift", { last4: m.last4 ?? "" }) : tc("pCard", { card: "" }).trim()).join(" + ");
  const what = (svcs: { name: string }[], staffId?: string | null) => {
    const w = svcs.map((s) => s.name).join(" + ");
    const n = name(staffId);
    return w && n ? t("withName", { what: w, name: n }) : w || n;
  };
  const src = (s: string) => (SOURCES.has(s) ? t(`src_${s}` as "src_web") : s);

  const row = (e: TLEvent) => {
    let title: React.ReactNode = "", sub = "", act: React.ReactNode = null, tone = "";
    const v = e.visit, a = e.appt;
    switch (e.kind) {
      case "paid": case "refund": {
        tone = e.kind === "paid" ? "ok" : "";
        const staff = v ? staffOf(v) : "";
        title = <><b>{t(e.kind === "paid" ? "ev_paid" : "ev_refund", { amount: $(Number(v?.total ?? 0)) })}</b>{v && how(v) ? ` · ${how(v)}` : ""}{v && Number(v.tip) > 0 ? ` · ${t("evTip", { amount: $(Number(v.tip)), name: staff })}` : ""}</>;
        sub = [v ? t("evTicket", { n: v.number }) : "", (v?.services ?? []).map((s) => s.name).join(" + "), when(e.at)].filter(Boolean).join(" · ");
        if (actions && v && e.kind === "paid") act = <Link className="btn ghost sm" href={`/r/${receiptCode(v.ticket_id)}`}>{t("resend")}</Link>;
        break;
      }
      case "booked":
        title = t("ev_booked", { when: f.dateTime(new Date(e.at), { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) });
        sub = [a ? what(a.services, a.staffId) : "", a?.source ? t("from", { source: src(a.source) }) : ""].filter(Boolean).join(" · ");
        if (actions) act = <Link className="btn ghost sm" href={`/calendar?view=day&d=${dayKey(new Date(e.at))}`}>{t("open")}</Link>;
        break;
      case "here": {
        const n = name(a?.staffId);
        title = n ? t("ev_hereWith", { name: n }) : t("ev_here");
        sub = [a?.services.map((s) => s.name).join(" + "), when(e.at)].filter(Boolean).join(" · ");
        break;
      }
      case "noshow": case "canceled":
        title = t(e.kind === "noshow" ? "ev_noshow" : "ev_canceled");
        sub = [a ? what(a.services, a.staffId) : "", when(e.at)].filter(Boolean).join(" · ");
        break;
      case "note": case "care":
        title = t(e.kind === "note" ? "ev_note" : "ev_care", { body: e.body ?? "" });
        sub = [e.by ? t("by", { name: e.by }) : "", when(e.at)].filter(Boolean).join(" · ");
        break;
      case "gift":
        tone = "warn";
        title = t("ev_gift", { last4: e.gift?.last4 ?? "", amount: $(e.gift?.balanceCents ?? 0) });
        sub = when(e.at);
        break;
      case "photo":
        title = t("ev_photo");
        sub = [e.by ? t("by", { name: e.by }) : "", when(e.at)].filter(Boolean).join(" · ");
        break;
      case "joined":
        title = t("ev_joined");
        sub = f.dateTime(new Date(e.at), { dateStyle: "medium" });
        break;
    }
    return (
      <li key={e.id} className="tl-ev" data-kind={e.kind} data-testid="tl-event">
        <span className={`tl-ic ${tone}`} aria-hidden="true">{ICON[e.kind]}</span>
        <div className="tl-body"><div className="tl-t">{title}</div>{sub && <div className="cap">{sub}</div>}</div>
        {act}
      </li>
    );
  };

  if (!events.length) return <div className="cap tl-empty">{emptyText ?? t("empty")}</div>;
  return (
    <div className="tl" data-testid="timeline">
      {secs.map((s) => (
        <section key={s.key + (s.month ?? "")} aria-label={head(s)}>
          <div className="eyebrow tl-h">{head(s)}</div>
          <ul className="tl-list">{s.events.map(row)}</ul>
        </section>
      ))}
    </div>
  );
}
