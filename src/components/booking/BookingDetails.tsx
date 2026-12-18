"use client";
// ONE booking details body for every role (Dec 18, Oliver: "Did you use component yet" on the tech Home sheet).
// Desk calendar (DetailsDrawer) and tech phone (Home · Later today, Calendar) both render this: status + source,
// big time, until/length/tech, Booked → Paid steps, phone ••last 4 + client profile, care note, services + total, note.
// Each role brings its own buttons (footer) and extras through slots; who may do what = bookPowers + Roles.
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { EventIcon, ListCard, ListRow } from "@/components/kit";
import { formatCents } from "@/lib/money";
import { fmtPhone } from "@/lib/onboarding/data";
import { fmtMin, minutesOf } from "@/lib/booking/grid";
import { SOURCE_KIND_KEY, sourceKind } from "@/lib/booking/sourceTag";
import { isHere } from "@/lib/booking/turns";
import { STAGES, finishedOf, stageOf, statusOf } from "@/lib/booking/apptState";
import { last4 } from "@/lib/clients";
import { isMasked } from "@/lib/clientContact";
import type { Appt } from "@/lib/booking/appts";

export function BookingDetailsBody({ a, techName, fullPhone = false, heroExtra, reach, svcEdit, editing, after, testId }: {
  a: Appt;
  /** Who does it; undefined = Anyone. */
  techName?: string;
  /** Owner only (bookPowers.fullPhone); everyone else sees ••last 4. */
  fullPhone?: boolean;
  /** Under the steps line (desk: who was told about the check-in). */
  heroExtra?: ReactNode;
  /** Under the phone row (desk: Call / Text buttons). */
  reach?: ReactNode;
  /** Small link beside "Services · n" (desk: Edit). */
  svcEdit?: ReactNode;
  /** Replaces the services list while editing (desk). */
  editing?: ReactNode;
  /** After services + note (client facts, hints, lock reason). */
  after?: ReactNode;
  testId?: string;
}) {
  const t = useTranslations("calendar");
  const st = statusOf(a);
  const here = isHere(a);
  const fin = finishedOf(a);
  const step = stageOf(a);
  const sm = minutesOf(a.start), em = minutesOf(a.end);
  const len = em - sm;
  const lenTxt = len >= 60 ? `${Math.floor(len / 60)}h${len % 60 ? ` ${t("min", { n: len % 60 })}` : ""}` : t("min", { n: len });
  const hereMin = here ? Math.max(0, Math.round((Date.now() - new Date(a.arrivedAt!).getTime()) / 60_000)) : 0;
  const finTime = fin ? new Date(fin.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "";
  const total = a.services.reduce((x, s) => x + s.cents, 0);
  const phone = a.client?.phone ?? "";
  const tone = fin ? "ad-ready" : st === "confirmed" || st === "arrived" || here ? "jade" : st === "booked" ? "warn" : "";
  return (
    <div className="ad-body" data-testid={testId}>
      <div className="ad-hero">
        <div className="ad-tags">
          <span className={`tag ${tone}`} data-testid="appt-status">{fin ? t("st_ready") : here && st !== "arrived" ? t("hereTag", { min: hereMin }) : t(`st_${st}`)}</span>
          <span className="cap">{t(SOURCE_KIND_KEY[sourceKind(a.source)])}</span>
          {(a.repeatRuleId || a.repeat) && <span className="tag">{t("repeats")}</span>}
        </div>
        <div className="ad-time num">{fmtMin(sm)}</div>
        <div className="cap ad-sub">{t("adUntil", { date: new Date(a.start).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }), len: lenTxt, end: fmtMin(em) })} · {techName ?? t("anyone")}</div>
        {heroExtra}
        {fin && <div className="ad-fin" data-testid="ready-line"><EventIcon kind="fin" size="sm" /><span>{t("finLine", { name: fin.by || t("theTech"), time: finTime })}</span></div>}
        {step >= 0 && <ol className="ad-steps" aria-label={fin ? t("st_ready") : t(`st_${st}`)}>
          {STAGES.map((k, i) => <li key={k} className={i < step ? "done" : i === step ? "now" : ""} aria-current={i === step ? "step" : undefined}><i />{t(`adStep_${k}`)}</li>)}
        </ol>}
        {(phone || a.client?.id) && <div className="ad-who">
          {phone ? fullPhone && !isMasked(phone)
            ? <span className="num" data-testid="appt-phone">{fmtPhone(phone)} <span className="tag">{t("adOwnerOnly")}</span></span>
            : <span className="num cap" data-testid="appt-phone">{t("adPhone", { last4: last4(phone) })}</span>
            : <span />}
          {a.client?.id && <a href={`/clients/${a.client.id}`} className="btn sm" data-testid="appt-client">{t("profile")} ›</a>}
        </div>}
        {reach}
      </div>
      {a.client?.care && <div className="card cl-care"><b>▲ {t("care")}</b></div>}
      {editing ?? (a.services.length > 0 && <ListCard title={<span className="ad-svc-h">{t("adServices", { n: a.services.length })}{svcEdit}</span>}>
        {a.services.map((s, i) => <ListRow key={i} className="ad-svc" title={s.name} meta={t("min", { n: s.minutes })} value={formatCents(s.cents)} />)}
        <ListRow kind="total" className="ad-total" title={t("totalPreTip")} value={<span data-testid="appt-total">{formatCents(total)}</span>} />
      </ListCard>)}
      {a.note && <div className="ad-note-box" data-testid="appt-note">{a.note}</div>}
      {after}
    </div>
  );
}
