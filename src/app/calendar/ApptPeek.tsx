"use client";
// Hover card for a calendar booking (mouse only): full name, time, services, tech, status, where it was booked.
// Narrow columns cut names ("Kimb…"); this shows the whole booking without opening the drawer.
import { SOURCE_TAG_KEY, sourceTag } from "@/lib/booking/sourceTag";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { formatCents } from "@/lib/money";
import { isBlocked, type Appt } from "@/lib/booking/appts";
import { fmtMin, minutesOf } from "@/lib/booking/grid";
import { finishedOf, statusOf } from "./BookDrawers";

const W = 260;

type Peek = { a: Appt; r: DOMRect };

/** Hook: spread `bind(a)` on a booking block, render `card` once. */
export function useApptPeek(staffName: (id?: string | null) => string, off = false) {
  const [peek, setPeek] = useState<Peek | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; setPeek(null); }, []);
  const bind = (a: Appt) => ({
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "mouse" || off || isBlocked(a)) return;
      const el = e.currentTarget;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setPeek({ a, r: el.getBoundingClientRect() }), 250);
    },
    onPointerLeave: clear,
    onPointerDownCapture: clear,
  });
  const card = peek && !off ? <PeekCard a={peek.a} r={peek.r} staff={staffName(peek.a.staffId)} /> : null;
  return { bind, card };
}

function PeekCard({ a, r, staff }: { a: Appt; r: DOMRect; staff: string }) {
  const t = useTranslations("calendar");
  if (typeof document === "undefined") return null;
  // The tech tapped Finish = "Ready to pay", never still "In chair" (Oliver, Dec 15). Same rule as the drawer.
  const st = finishedOf(a) ? "ready" : statusOf(a);
  const s = minutesOf(a.start), e = minutesOf(a.end);
  const total = a.services.reduce((x, y) => x + y.cents, 0);
  const tg = sourceTag(a.source), src = [tg === "phone" ? "" : tg, t(SOURCE_TAG_KEY[tg])];
  const vw = window.innerWidth, vh = window.innerHeight;
  const left = r.right + 8 + W <= vw ? r.right + 8 : Math.max(8, r.left - 8 - W);
  const top = Math.min(Math.max(8, r.top), vh - 220);
  return createPortal(
    <div className="cal-peek" role="tooltip" data-testid="cal-peek" style={{ left, top, width: W }}>
      <div className="cal-peek-h">
        <b>{a.client?.care ? "▲ " : ""}{a.client?.name || t("walkIn")}</b>
        <span className={`cb-src ${src[0]}`}>{src[1]}</span>
      </div>
      <div className="cal-peek-t num">{fmtMin(s)} – {fmtMin(e)} · {e - s} min</div>
      {a.services.length > 0 && <ul className="cal-peek-svc">{a.services.map((x, i) => <li key={i}><span>{x.name}</span><span className="num">{formatCents(x.cents).replace(/\.00$/, "")}</span></li>)}</ul>}
      <div className="cal-peek-f">
        <span>{staff}</span>
        <span className={`cal-peek-st ${st}`}>{t(`st_${st}` as "st_booked")}</span>
      </div>
      {a.services.length > 1 && <div className="cal-peek-tot"><span>{t("peekTotal")}</span><b className="num">{formatCents(total)}</b></div>}
    </div>, document.body);
}
