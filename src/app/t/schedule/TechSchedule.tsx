"use client";
// Tech app · My calendar (tech phone PR 3, Dec 14; was My schedule, Tech App board T2–T4): Day = the desk calendar for
// one tech (same blocks + colours, free slots with + Book, a quiet now line) and Week (clients + $ booked per day, how full).
// It is also where booking starts: + Book in the bar or on a free slot (the Book tab is gone). Tap a client → details (time, services, price, status, care note flag,
// client profile). Own bookings only, no client phone numbers.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { sourceKind } from "@/lib/booking/sourceTag";
import { Button, Drawer, Segmented, Toast } from "@/components/kit";
import { formatCents } from "@/lib/money";
import { addDays, dayKey, lanes, minutesOf } from "@/lib/booking/grid";
import { weekStart, isoDay } from "@/lib/closeday";
import type { Appt } from "@/lib/booking/appts";
import { TechShell, useTechMe } from "../tech";
import { KIND_CLASS, fmtMins, freeSlots, gridHours, lockOf, minsSince, techKind } from "@/lib/booking/techday";
import { SAY_KEY, canStart, svcCents, svcNames, timeOf, undoTechBooking, useMyAppts, useNow } from "../data";
import { StartButton } from "../StartButton";
import { can, useRolePerms } from "@/lib/roles";
import type { TechMe } from "../tech";

const $ = formatCents;
const shift = (d: string, n: number) => dayKey(addDays(new Date(`${d}T12:00:00`), n));
const dayLabel = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", opts);

export default function TechSchedule() {
  const t = useTranslations("tech");
  const { me, err } = useTechMe();
  const params = useSearchParams();
  const [view, setView] = useState<"day" | "week">("day");
  const [day, setDay] = useState(params.get("d") || isoDay());
  const [openId, setOpenId] = useState<string | null>(params.get("open"));
  const wk = weekStart(day);
  const list = useMyAppts(me, view === "day" ? day : wk, view === "day" ? 1 : 7);
  const open = list.find((a) => a.id === openId) ?? null;
  const perms = useRolePerms(me?.live ? me.salonId : "demo", !me?.live);
  const mayBook = !!me && can(perms, me.role, "tech.book", me.id);
  // A booking made / changed / canceled on the Book steps comes back here with one line (and Undo for a new one).
  const [say, setSay] = useState<{ text: string; undo?: string } | null>(null);
  useEffect(() => {
    try { const v = sessionStorage.getItem(SAY_KEY); if (v) { sessionStorage.removeItem(SAY_KEY); setSay(JSON.parse(v)); } } catch { /* private mode */ }
  }, []);
  useEffect(() => { if (!say) return; const h = setTimeout(() => setSay(null), say.undo ? 8000 : 4000); return () => clearTimeout(h); }, [say]);
  const undoBook = async (id: string) => {
    setSay(null);
    try { await undoTechBooking(me, id); setSay({ text: tb("undone") }); } catch { setSay({ text: tb("offline") }); }
  };
  const tb = useTranslations("staffBook");

  return (
    <TechShell title={t("tab_schedule")} me={me} err={err}
      action={mayBook ? <Link className="btn sm" href={`/t/book?d=${day}`} data-testid="cal-book">{t("bookPlus")}</Link> : null}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Segmented label={t("view")} value={view} onChange={setView} options={[{ value: "day", label: t("day") }, { value: "week", label: t("week") }]} />
        <span style={{ flex: 1 }} />
        <Button size="sm" className="tc-arrow" aria-label={t("before")} onClick={() => setDay(shift(day, view === "day" ? -1 : -7))}>‹</Button>
        <Button size="sm" onClick={() => setDay(isoDay())}>{t("today")}</Button>
        <Button size="sm" className="tc-arrow" aria-label={t("after")} onClick={() => setDay(shift(day, view === "day" ? 1 : 7))}>›</Button>
      </div>
      {view === "day"
        ? <Swipe onPrev={() => setDay(shift(day, -1))} onNext={() => setDay(shift(day, 1))}><Day day={day} list={list} onOpen={setOpenId} mayBook={mayBook} /></Swipe>
        : <Week start={wk} list={list} onPick={(d) => { setDay(d); setView("day"); }} />}
      {open && <Details a={open} me={me} onClose={() => setOpenId(null)} />}
      {say && <Toast action={say.undo ? { label: tb("undo"), onClick: () => void undoBook(say.undo!) } : undefined}>{say.text}</Toast>}
    </TechShell>
  );
}

/** Swipe left / right on the day to go to the next / previous day (a short, mostly sideways swipe). */
function Swipe({ onPrev, onNext, children }: { onPrev: () => void; onNext: () => void; children: React.ReactNode }) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return (
    <div data-testid="day-swipe" style={{ display: "flex", flexDirection: "column", gap: 12, touchAction: "pan-y" }}
      onTouchStart={(e) => { const p = e.touches[0]; from.current = { x: p.clientX, y: p.clientY }; }}
      onTouchEnd={(e) => {
        const f = from.current; from.current = null;
        if (!f) return;
        const p = e.changedTouches[0], dx = p.clientX - f.x, dy = p.clientY - f.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? onNext : onPrev)();
      }}>
      {children}
    </div>
  );
}

/** One px per minute × this: an hour is 64px, a 15-min booking still reads. */
const PXM = 64 / 60;
const hourLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString("en-US", { hour: "numeric" });
const clock = (msv: number) => timeOf(new Date(msv).toISOString());

/** My calendar (tech phone PR 3, board 8A): the desk calendar, one column, only my bookings. Same blocks + colours as
 *  the salon iPad (blue = in the chair with its light, orange light = over time, amber = finished, red stripes = not
 *  confirmed), free time as a dashed slot with + Book, a quiet now line (red is for problems). */
function Day({ day, list, onOpen, mayBook }: { day: string; list: Appt[]; onOpen: (id: string) => void; mayBook: boolean }) {
  const t = useTranslations("tech");
  const now = useNow();
  const isToday = day === isoDay();
  const past = day < isoDay();
  const clients = list.filter((x) => x.status !== "blocked");
  const booked = clients.reduce((x, a) => x + svcCents(a), 0);
  const [h0, h1] = gridHours(list, isToday ? now : undefined);
  const free = past ? [] : freeSlots(list.filter((a) => a.status !== "canceled"), day, { now: isToday ? now : undefined, openHr: h0, closeHr: h1 });
  const base = new Date(`${day}T00:00:00`).getTime();
  const y = (msv: number) => ((msv - base) / 60000 - h0 * 60) * PXM;
  // Two of my bookings at the same time (the desk double-booked me): side by side, like the desk calendar.
  const ln = lanes(list.map((a) => ({ id: a.id, start: minutesOf(a.start), end: minutesOf(a.end) })));
  const nowRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (isToday) nowRef.current?.scrollIntoView({ block: "nearest" }); }, [isToday, day]);
  return <>
    <b className="tc-title" data-testid="day-title">{isToday ? `${t("today")} · ` : ""}{dayLabel(day, { weekday: "short", month: "short", day: "numeric" })} · {t("clientsN", { n: clients.length })}{booked ? ` · ${$(booked).replace(/\.00$/, "")}` : ""}{free.length ? ` · ${t("freeN", { n: free.length })}` : ""}</b>
    {clients.length === 0 && <p className="cap">{t("noClients")}</p>}
    <div className="tc-grid" data-testid="my-day" style={{ height: (h1 - h0) * 60 * PXM }}>
      {Array.from({ length: h1 - h0 }, (_, i) => <div key={i} className="tc-hr" style={{ top: i * 60 * PXM }}><span>{hourLabel(h0 + i)}</span></div>)}
      {free.map((f) => {
        const m = Math.round((f.from - base) / 60000);
        const body = <><span className="cap">{t("freeSlot", { from: clock(f.from), to: clock(f.to) })}</span>{mayBook && <span className="btn sm">{t("bookPlus")}</span>}</>;
        const style = { top: y(f.from) + 2, height: Math.max(28, y(f.to) - y(f.from) - 4) };
        return mayBook
          ? <Link key={f.from} href={`/t/book?d=${day}&m=${m}`} className="tc-free" style={style} data-testid="free-gap">{body}</Link>
          : <div key={f.from} className="tc-free" style={style} data-testid="free-gap">{body}</div>;
      })}
      {list.map((a) => <Block key={a.id} a={a} now={isToday ? now : undefined} top={y(new Date(a.start).getTime())} bottom={y(new Date(a.end).getTime())} lane={ln[a.id]} onOpen={onOpen} />)}
      {isToday && now >= base + h0 * 3600000 && now <= base + h1 * 3600000 && (
        <div ref={nowRef} className="tc-now" style={{ top: y(now) }} data-testid="now-line" role="separator" aria-label={t("nowLine", { time: clock(now) })}><span>{clock(now)}</span><i /></div>
      )}
    </div>
  </>;
}

function Block({ a, now, top, bottom, lane, onOpen }: { a: Appt; now?: number; top: number; bottom: number; lane?: { lane: number; lanes: number }; onOpen: (id: string) => void }) {
  const L = lane ?? { lane: 0, lanes: 1 };
  const side = L.lanes > 1 ? { left: `calc(52px + (100% - 56px + 4px) * ${L.lane / L.lanes})`, right: "auto", width: `calc((100% - 56px - ${4 * (L.lanes - 1)}px) / ${L.lanes})` } : {};
  const t = useTranslations("tech");
  const k = techKind(a, now);
  const h = Math.max(24, bottom - top - 4);
  const mins = (new Date(a.end).getTime() - new Date(a.start).getTime()) / 60000;
  const inFor = now !== undefined && (k === "chair" || k === "late") ? minsSince(a.arrivedAt ?? a.start, now) : 0;
  const status = k === "blocked" ? `${timeOf(a.start)} – ${timeOf(a.end)}` : k === "paid" ? t("sPaid") : k === "fin" ? t("sFinished")
    : k === "late" ? t("sOver", { time: fmtMins(inFor - mins, t("minUnit")) })
    : k === "chair" ? t("chairFor", { time: fmtMins(inFor, t("minUnit")) })
    : k === "here" ? t("sCheckedIn") : k === "conf" ? t("confirmed") : k === "msg" ? t("sMessaged") : t("notConfirmed");
  return (
    <button type="button" className={`cb ${KIND_CLASS[k]}${h < 36 ? " xs" : h < 50 ? " mid" : ""}`} data-testid="my-appt" data-kind={k}
      style={{ top: top + 2, height: h, ...side, ...(k === "chair" ? { "--used": `${Math.min(100, Math.round((inFor / Math.max(1, mins)) * 100))}%` } as React.CSSProperties : {}) }}
      onClick={() => onOpen(a.id)} aria-label={`${timeOf(a.start)} ${a.status === "blocked" ? t("brk") : a.client?.name || t("walkIn")} · ${status}`}>
      <b>{a.status === "blocked" ? t("brk") : <>{a.client?.care ? "▲ " : ""}{a.client?.name || t("walkIn")}</>}</b>
      {k !== "blocked" && <span className="m">{timeOf(a.start)} · {svcNames(a)}</span>}
      <span className="s">{status}</span>
      {k === "chair" && <span className="trace-over" aria-hidden data-testid="trace-chair" />}
      {k === "late" && <span className="trace-over late" aria-hidden data-testid="trace-over" />}
    </button>
  );
}

function Status({ a }: { a: Appt }) {
  const t = useTranslations("tech");
  if (a.ticketStatus === "paid" || a.status === "done") return <span className="tag">{t("sPaid")}</span>;
  if (a.status === "arrived") return <span className="tag jade">{t("sChair")}</span>;
  if (a.arrivedAt && (a.status === "booked" || a.status === "confirmed")) return <span className="tag jade" data-testid="s-checked-in">{t("sCheckedIn")}</span>;
  if (a.status === "confirmed") return <span className="tag">{t("confirmed")}</span>;
  if (a.status === "blocked") return <span className="tag">{t("brk")}</span>;
  return <span className="tag" style={{ background: "var(--orange-soft)", color: "#B5470A" }}>{t("notConfirmed")}</span>;
}

function Week({ start, list, onPick }: { start: string; list: Appt[]; onPick: (d: string) => void }) {
  const t = useTranslations("tech");
  const days = Array.from({ length: 7 }, (_, i) => shift(start, i));
  const today = isoDay();
  return <>
    <div className="card" style={{ padding: 0 }} data-testid="my-week">
      {days.map((d) => {
        const mine = list.filter((a) => dayKey(new Date(a.start)) === d);
        const mins = mine.reduce((x, a) => x + (new Date(a.end).getTime() - new Date(a.start).getTime()) / 60000, 0);
        const pct = Math.min(100, Math.round((mins / (8 * 60)) * 100));
        return (
          <button key={d} type="button" className={`t-row${d === today ? " today" : d < today ? " past" : ""}`} onClick={() => onPick(d)} aria-current={d === today ? "date" : undefined}>
            <span style={{ width: 48, textAlign: "center" }}><span className="cap">{d === today ? t("today") : dayLabel(d, { weekday: "short" })}</span><b style={{ display: "block", fontSize: 18 }}>{dayLabel(d, { day: "numeric" })}</b></span>
            <span style={{ flex: 1 }}><b>{mine.length ? t("clientsBooked", { n: mine.length, amount: $(mine.reduce((x, a) => x + svcCents(a), 0)) }) : t("noClientsShort")}</b>
              <div className="t-bar" style={{ marginTop: 6 }}><span style={{ width: `${pct}%` }} /></div></span>
          </button>
        );
      })}
    </div>
    <span className="cap">{t("weekHint")}</span>
  </>;
}

function Details({ a, me, onClose }: { a: Appt; me: TechMe | null; onClose: () => void }) {
  const t = useTranslations("tech");
  const tb = useTranslations("staffBook");
  // Change / Cancel my own booking (Dec 13): same switches + paid lock as My day; the steps live on /t/book.
  const perms = useRolePerms(me?.live ? me.salonId : "demo", !me?.live);
  const lock = lockOf(a);
  const mayEdit = !!me && can(perms, me.role, "tech.edit", me.id);
  const mayCancel = !!me && can(perms, me.role, "tech.cancel", me.id);
  // Client in the chair with an open ticket: upsells go straight onto the ticket (same page as scanning the slip).
  const upsell = lock === "started" && a.ticketId && a.ticketStatus !== "paid" && !a.ticketReady ? a.ticketId : null;
  const why = upsell || (lock === "started" && canStart(a)) ? "" : lock === "started" && a.ticketReady ? t("sentToDesk") : lock === "paid" ? tb("lockPaid") : lock === "started" ? tb("lockStarted") : !mayEdit && !mayCancel ? tb("lockOff") : "";
  const footer = (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
      {upsell && <Link className="btn primary block" href={`/t/ticket/${upsell}`} data-testid="sched-add">{t("addService")}</Link>}
      {me && canStart(a) && <StartButton me={me} a={a} testId="sched-start" />}
      {!lock && mayEdit && <Link className={`btn block ${me && canStart(a) ? "" : "primary"}`} href={`/t/book?open=${a.id}`} data-testid="sched-change">{tb("change")}</Link>}
      {!lock && mayCancel && <Link className="btn block sb-danger" href={`/t/book?open=${a.id}&cancel=1`} data-testid="sched-cancel">{tb("cancelBtn")}</Link>}
      <Button block onClick={onClose}>{t("close")}</Button>
    </div>
  );
  return (
    <Drawer title={a.client?.name || t("walkIn")} onClose={onClose} footer={footer}>
      <div data-testid="appt-detail" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="cap">{timeOf(a.start)} – {timeOf(a.end)} · {dayLabel(dayKey(new Date(a.start)), { weekday: "short", month: "short", day: "numeric" })} · {fmtMins((new Date(a.end).getTime() - new Date(a.start).getTime()) / 60000, t("minUnit"))}</div>
        <div className="group" style={{ boxShadow: "none", border: "1px solid var(--line)" }}>
          {a.services.map((s, i) => <div key={i} className="row" style={{ minHeight: 44 }}><span className="grow">{s.name}<span className="cap" style={{ display: "block" }}>{t("minutes", { n: s.minutes })}</span></span><b className="num">{$(s.cents)}</b></div>)}
          {a.services.length > 1 && <div className="row" style={{ minHeight: 44 }}><b className="grow">{t("totalBeforeTip")}</b><b className="num">{$(svcCents(a))}</b></div>}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><Status a={a} />{a.repeat && <span className="tag">{t("repeats", { n: a.repeat.everyWeeks })}</span>}{sourceKind(a.source) === "online" ? <span className="tag">{t("bookedOnline")}</span> : null}{a.client?.care && <span className="tag" style={{ background: "#FDEEE6", color: "#B5470A" }}>{t("careNote")}</span>}</div>
        {a.note && <div className="note">{a.note}</div>}
        {a.client?.id && <Link className="btn" href={`/clients/${a.client.id}`} data-testid="appt-client">{t("clientProfile")}</Link>}
        {why ? <span className="cap" data-testid="sched-lock">{why}</span> : !upsell && (!mayEdit || !mayCancel) && <span className="cap">{t("askDesk")}</span>}
      </div>
    </Drawer>
  );
}
