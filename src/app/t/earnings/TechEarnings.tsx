"use client";
// Tech app · My earnings (Dec 14, tech phone 5/5): my own money only (`my_earnings`) for ANY dates: ‹ › steps back and
// forward, the picker takes any range + quick picks (Oliver's date rule). Plain dates ("Mon, Dec 14"), never ISO.
// Tickets grouped by day. Print is a quiet button at the bottom (the slip is for reading; paper is the rare case).
import SlideLink from "../SlideLink";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, DateRangePicker, Empty, Toast, type RangePreset } from "@/components/kit";
import { EarningsSlip, useEarningsPrint } from "@/app/earnings/Earnings";
import { PrinterSetup, usePrinter } from "@/components/PrinterSetup";
import { formatCents } from "@/lib/money";
import { isoDay } from "@/lib/closeday";
import { canGoForward, earnPresets, linesByDay, rangeDays, shiftRange, type EarnRange } from "@/lib/techEarnings";
import { TechShell, useTechMe } from "../tech";
import { timeOf, useMyEarnings } from "../data";

const $ = formatCents;

export default function TechEarnings() {
  const t = useTranslations("tech");
  const f = useFormatter();
  const { me, err } = useTechMe();
  const today = isoDay();
  const [r, setR] = useState<EarnRange>({ from: today, to: today });
  const row = useMyEarnings(me, r);
  const printSlips = useEarningsPrint(me?.salonId, me ? !me.live : false);
  const printer = usePrinter();
  const [toast, setToast] = useState("");
  const presets: RangePreset[] = useMemo(() => earnPresets(today).map((p) => ({ ...p, label: t(`range_${p.key}`) })), [today, t]);
  const day = (d: string) => f.dateTime(new Date(`${d}T12:00:00`), { weekday: "short", month: "short", day: "numeric" });
  const label = r.from === r.to ? day(r.from) : `${day(r.from)} – ${day(r.to)}`;
  const many = rangeDays(r) > 1;
  const groups = row?.lines?.length ? linesByDay(row.lines) : [];
  const isToday = r.from === today && r.to === today;
  return (
    <TechShell title={t("myEarnings")} me={me} err={err}>
      <div className="te-range" data-testid="earn-range-row">
        <button type="button" className="btn sm act-ic" aria-label={t("rangePrev")} data-testid="earn-prev" onClick={() => setR(shiftRange(r, -1, today))}>‹</button>
        <DateRangePicker label={t("period")} from={r.from} to={r.to} max={today} presets={presets} onChange={(from, to) => setR({ from, to })} data-testid="earn-range" />
        <button type="button" className="btn sm act-ic" aria-label={t("rangeNext")} data-testid="earn-next" disabled={!canGoForward(r, today)} onClick={() => setR(shiftRange(r, 1, today))}>›</button>
      </div>
      {row === undefined ? <div aria-busy="true" style={{ height: 160 }} />
        : !row || !row.tickets ? (
          <Empty title={t("noEarnings")} testId="earn-empty"
            action={isToday ? <Link className="btn sm" href="/t/schedule">{t("openCalendar")}</Link>
              : <Button size="sm" onClick={() => setR({ from: today, to: today })}>{t("backToday")}</Button>}>
            {t("noEarningsWhy", { dates: label })}
          </Empty>
        ) : <>
          <EarningsSlip r={row} />
          {groups.length > 0 && <section data-testid="my-tickets">
            <h2 className="te-h">{t("ticketsN", { n: row.lines!.length })}</h2>
            {groups.map((g) => (
              <div key={g.day} className="te-day" data-testid="earn-day">
                {many && <div className="te-dh">{day(g.day)}</div>}
                <div className="group">
                  {g.lines.map((l) => {
                    const body = <>
                      <span className="te-when"><b>#{l.number}</b><span className="cap">{timeOf(l.at)}</span></span>
                      <span className="te-svc">{l.services}{l.tip_card_cents + l.tip_cash_cents ? <span className="cap te-tip"> · {t("tipAmount", { amount: $(l.tip_card_cents + l.tip_cash_cents) })}</span> : null}</span>
                      <b className="num">{$(l.services_cents)}</b>
                    </>;
                    // Tap = the paid ticket, look only (Oliver, Dec 15). Rows without an id (older server) stay plain.
                    return l.id ? (
                      <SlideLink key={`${l.number}-${l.at}`} className="te-row te-link" href={`/t/ticket/${l.id}?from=earn`} data-testid="earn-ticket"
                        onClick={() => { if (l.id!.startsWith("demo-paid-")) try { sessionStorage.setItem(`nailpos.demoPaid.${l.id}`, JSON.stringify(l)); } catch { /* storage blocked */ } }}>
                        {body}<span className="te-go" aria-hidden>›</span>
                      </SlideLink>
                    ) : <div key={`${l.number}-${l.at}`} className="te-row">{body}</div>;
                  })}
                </div>
              </div>
            ))}
          </section>}
          <div className="te-print">
            <Button size="sm" data-testid="tech-print" onClick={() => void printSlips([row], me!.salonName, label).then(printer.refresh)
              .catch((e) => { setToast((e as Error).message); setTimeout(() => setToast(""), 3500); })}>{t("printMine")}</Button>
            <PrinterSetup p={printer} inline />
          </div>
        </>}
      {toast && <Toast>{toast}</Toast>}
    </TechShell>
  );
}
