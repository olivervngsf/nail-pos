"use client";
// Today as a board (design "Twenty CRM ideas" frame C, Dec 3): the day's clients in 5 columns, Booked → Here, waiting →
// In chair → To bill → Paid, with a count + $ on each column. Drag a card one step right (or tap its button on touch
// screens): check in, seat, done, charge. Each move is the same step the calendar / checkout already does (same
// outbox, works offline). Any day: ‹ date › (past days show what happened, no moves). Phones: 5 count tiles on top,
// one column at a time (frame "C · Today board on a phone"). Calendar in the List · Calendar · Board switch = /calendar.
import { withFrom } from "@/lib/flowBack";
import { useLivePull } from "@/lib/live";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { sourceKind } from "@/lib/booking/sourceTag";
import { Button, Chip, DatePicker, LeftMenu, OfflineBanner, Segmented, SyncPill, Toast, TopBar, Page, EventIcon, type EventKind } from "@/components/kit";
import { addDaysIso } from "@/components/kit/DatePicker";
import { useDesk, type Desk } from "@/lib/desk";
import { formatCents } from "@/lib/money";
import { putAppt, pullAppts, useAppts, type Appt } from "@/lib/booking/appts";
import { at, dayKey, fmtMin, hm, minutesOf } from "@/lib/booking/grid";
import { liveBoard } from "@/lib/booking/board";
import { turnCounts, turnOrder } from "@/lib/booking/turns";
import { STAGES, canMove, colCents, forStaff, nextStage, todayBoard, type BoardCard, type Stage } from "@/lib/booking/todayBoard";
import { getTicket, pullTickets, useTickets } from "@/lib/checkout/store";
import { SeatDrawer, WalkInDrawer, seatAppt, useTick } from "@/app/calendar/WalkIns";
import { ticketFor } from "@/app/calendar/BookDrawers";
import { useLaps } from "@/lib/liveLap";

/** Same event icons as Activity + the pop-ups (kit EventIcon). In the chair has none: its blue light trace says it. */
const STAGE_ICON: Partial<Record<Stage, EventKind>> = { booked: "book", here: "here", bill: "fin", paid: "paid" };

const VIEW_KEY = "nailpos.todayView";
const $ = (c: number) => formatCents(c);
const $0 = (c: number) => formatCents(c).replace(/\.00$/, "");

/** List · Calendar · Board. Calendar = the existing Calendar page (day view). The pick is kept on this device. */
export function TodayViews({ value, day }: { value: "list" | "board"; day?: string }) {
  const t = useTranslations("board");
  const router = useRouter();
  return <Segmented label={t("views")} value={value} options={[{ value: "list", label: t("vList") }, { value: "calendar", label: t("vCalendar") }, { value: "board", label: t("vBoard") }]}
    onChange={(v) => {
      if (v === "calendar") return router.push(`/calendar?view=day&d=${day ?? dayKey(new Date())}`);
      try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ }
      router.push(`/today?view=${v}`);
    }} />;
}
/** The view this device used last (Board or List). */
export const savedTodayView = () => { try { return localStorage.getItem(VIEW_KEY) === "board" ? "board" : "list"; } catch { return "list"; } };

function useWide(px: number) {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${px}px)`);
    const on = () => setWide(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [px]);
  return wide;
}

export default function TodayBoard() {
  const { desk, err } = useDesk();
  if (err) return <Page width="full" style={{ padding: 24 }}><p className="hint err">{err}</p></Page>;
  if (!desk) return <div className="app" aria-busy="true" />;
  return <Board desk={desk} />;
}

/** The tech tapped Finish (from the Ready to pay work, #299); absent = not finished. */
const finishedAt = (c: BoardCard) => c.finishedAt;
const LAP_ON = { "bill:fin": "orange" } as const;

function Board({ desk }: { desk: Desk }) {
  const t = useTranslations("board");
  const router = useRouter();
  const wide = useWide(900);
  const today = dayKey(new Date());
  const [day, setDay] = useState(() => {
    const d = typeof location !== "undefined" ? new URLSearchParams(location.search).get("d") : null;
    return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : today;
  });
  useEffect(() => {
    const u = new URL(location.href);
    if (day === dayKey(new Date())) u.searchParams.delete("d"); else u.searchParams.set("d", day);
    history.replaceState(history.state, "", u);
  }, [day]);
  const from = useMemo(() => at(day, 0), [day]), to = useMemo(() => at(day, 24 * 60), [day]);
  const appts = useAppts(desk.salonId, from, to);
  const tickets = useTickets(desk.salonId);
  useTick(30_000);
  useLivePull(desk.salonId, desk.mode === "live", () => {
    const name = (id: string) => desk.staff.find((s) => s.id === id)?.name ?? "";
    void pullAppts(desk.salonId, from, to).catch(() => { /* offline: device copy */ });
    void pullTickets(desk.salonId, name, from).catch(() => { /* offline */ });
  });

  const now = Date.now();
  const isToday = day === today;
  const board = todayBoard(appts, tickets, day, now);
  // Live sessions (Dec 14): one lap when a card moves into In chair (Start) or the tech taps Finish; nothing on load.
  const laps = useLaps("today", isToday ? STAGES.flatMap((st) => board[st].map((c) => [c.id, st + (finishedAt(c) ? ":fin" : "")] as [string, string])) : [], LAP_ON);
  const [tech, setTech] = useState<string | null>(null);
  const [picked, setPhoneStage] = useState<Stage | null>(null);
  // phone: open on the stage that needs the desk now (in chair, then waiting, to bill, booked) until someone picks one
  const phoneStage: Stage = picked ?? ((["chair", "here", "bill", "booked"] as Stage[]).find((s) => board[s].length) ?? "booked");
  const [drag, setDrag] = useState<BoardCard | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [seat, setSeat] = useState<Appt | null>(null);
  const [walkIn, setWalkIn] = useState(false);
  const [more, setMore] = useState(false);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const say = (text: string, undo?: () => void) => setToast({ text, undo });
  const staffName = (id?: string | null) => desk.staff.find((s) => s.id === id)?.name ?? "";
  const nameOf = (c: BoardCard) => c.name || (c.walkIn ? t("walkInName") : t("noName"));

  // Who frees up first, for walk-ins with no tech picked (facts only; the desk decides).
  const nowDate = new Date(now);
  const nowSec = nowDate.getHours() * 3600 + nowDate.getMinutes() * 60 + nowDate.getSeconds();
  const turns = turnCounts(tickets, today);
  const staff = desk.staff.filter((s) => s.role === "tech" || s.clockedIn).map((s) => ({ id: s.id, name: s.name, clockedIn: s.clockedIn, turns: turns[s.id] ?? s.turns }));
  const rows = isToday ? liveBoard(staff, appts, nowSec, getTicket) : [];
  const free = rows.find((r) => r.state === "free");
  const soonest = rows.filter((r) => r.state === "busy" && r.secs !== null).sort((a, b) => (a.secs ?? 0) - (b.secs ?? 0))[0];
  const freeHint = free ? t("freeNow", { name: free.name }) : soonest ? t("freeIn", { name: soonest.name, ...hm(Math.max(1, Math.ceil((soonest.secs ?? 0) / 60))) }) : "";

  const move = (c: BoardCard, to: Stage) => {
    if (!canMove(c, to)) return say(t("cantMove"));
    const a = c.appt;
    const nowIso = new Date().toISOString();
    const nm = nameOf(c);
    if (to === "paid") {
      let id = c.ticket?.id;
      if (!id && a) { id = ticketFor(desk, a, a.staffId ?? null); putAppt({ ...a, status: "arrived", ticketId: id, arrivedAt: a.arrivedAt || nowIso }); }
      if (id) router.push(withFrom(`/checkout/${id}?pay=1`));
      return;
    }
    if (!a) return;
    const before = { ...a };
    if (to === "here") { putAppt({ ...a, arrivedAt: nowIso }); return say(t("msg_here", { name: nm }), () => putAppt(before)); }
    if (to === "chair") {
      if (!a.staffId) return setSeat(a);
      if (c.walkIn) seatAppt(desk, a, a.staffId);
      else { const id = ticketFor(desk, a, a.staffId); putAppt({ ...a, status: "arrived", ticketId: id, arrivedAt: a.arrivedAt || nowIso }); }
      return say(t("msg_chair", { name: nm, tech: staffName(a.staffId) }));
    }
    if (to === "bill") {
      // Done early: the booking ends now (the calendar shows it ready for the bill, the tech free).
      const start = Math.min(new Date(a.start).getTime(), Date.now() - 60_000);
      putAppt({ ...a, start: new Date(start).toISOString(), end: nowIso });
      return say(t("msg_bill", { name: nm }), () => putAppt(before));
    }
  };

  const total = STAGES.reduce((n, s) => n + board[s].length, 0);
  const paidSum = colCents(board.paid);
  const techs = desk.staff.filter((s) => s.role === "tech" || STAGES.some((st) => board[st].some((c) => c.staffIds.includes(s.id))));

  const card = (c: BoardCard) => {
    const step = isToday || c.stage === "bill" ? nextStage(c) : null;
    const tn = c.staffIds.map(staffName).filter(Boolean).join(", ");
    const a = c.appt;
    let right: React.ReactNode = null, extra: React.ReactNode = null, warn = false;
    if (c.stage === "booked" && a) {
      right = <span className="cap num">{fmtMin(minutesOf(a.start)).replace(/ [AP]M$/, "")}</span>;
      extra = a.status === "booked" ? <span className="tag cl-lost">{t("notConfirmed")}</span>
        : sourceKind(a.source) === "online" ? <span className="tag">{t("online")}</span> : <span className="tag jade">{t("confirmed")}</span>;
    } else if (c.stage === "here") {
      warn = (c.waitMin ?? 0) >= 15;
      right = <span className={`cap num ${warn ? "tb-warn" : ""}`}>{t("waitMin", { n: c.waitMin ?? 0 })}</span>;
      extra = <span className="cap">{c.walkIn && !a?.staffId ? freeHint : a ? t("bookedAt", { time: fmtMin(minutesOf(a.start)) }) : ""}</span>;
    } else if (c.stage === "chair") {
      right = <span className="cap num">{t("leftMin", hm(c.minsLeft ?? 0))}</span>;
      extra = <span className="tb-bar" role="progressbar" aria-valuenow={c.pct ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label={t("leftMin", hm(c.minsLeft ?? 0))}><i style={{ width: `${c.pct ?? 0}%` }} /></span>;
    } else if (c.stage === "bill") {
      right = <span className="num">{$(c.cents)}</span>;
      extra = <>
        {c.finishedAt ? <span className="tb-fin" data-testid="board-finished">{t("finished", { name: c.finishedBy || t("theTech"), time: new Date(c.finishedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) })}</span>
          : c.appt ? (c.overMin ? <span className="cap tb-warn">{t("timeUp", hm(c.overMin))}</span> : null) : <span className="cap">{t("fromCheckout")}</span>}
        <Button variant="primary" size="sm" className="tb-charge" onClick={() => move(c, "paid")} data-testid="board-charge">{t("step_paid")}</Button>
      </>;
    } else if (c.stage === "paid") {
      right = <span className="num">{$(c.cents)}</span>;
    }
    const pay = c.ticket?.payment?.method;
    const sub = c.stage === "paid"
      ? [c.ticket?.status === "refunded" ? t("refunded") : pay === "cash" ? t("payCash") : pay === "pay_link" ? t("payLink") : pay ? t("payCard") : c.ticket?.giftPays?.length ? t("payGift") : t("payCard"),
        c.tipCents ? t("tip", { amount: $0(c.tipCents) }) : "", tn].filter(Boolean).join(" · ")
      : [c.services.join(" + "), tn || (c.walkIn ? t("anyTech") : "")].filter(Boolean).join(" · ");
    const draggable = isToday && wide && !!nextStage(c) && c.stage !== "bill";
    return (
      <li key={c.id} className={`tb-card flow ${warn ? "warn" : ""} ${c.finishedAt ? "fin" : ""} ${c.stage === "paid" ? "paid" : ""} ${drag?.id === c.id ? "dragging" : ""}`} data-testid="board-card" data-stage={c.stage} data-name={nameOf(c)}
        draggable={draggable} onDragStart={(e) => { e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; setDrag(c); }}
        onDragEnd={() => { setDrag(null); setOver(null); }}>
        <div className="tb-top"><b>{nameOf(c)}</b>{right}</div>
        {sub && <div className="cap tb-sub">{sub}</div>}
        {extra}
        {step && step !== "paid" && <Button size="sm" className="tb-step" onClick={() => move(c, step)} data-testid={`board-step-${step}`}>{t(`step_${step}`)}</Button>}
        {isToday && c.stage === "chair" && <span className="trace-over" aria-hidden data-testid="trace-chair" />}
        {isToday && c.stage === "bill" && c.appt && (c.overMin ?? 0) > 0 && !finishedAt(c) && <span className="trace-over late" aria-hidden data-testid="trace-over" />}
        {laps.has(c.id) && <span className={`lap ${laps.get(c.id) === "orange" ? "or" : ""}`} aria-hidden data-testid="lap" />}
      </li>
    );
  };

  const column = (s: Stage) => {
    const list = forStaff(board[s], tech);
    const shown = s === "paid" && !more ? list.slice(0, 2) : list;
    const target = !!drag && canMove(drag, s);
    return (
      <section key={s} className={`tb-col ${s === phoneStage ? "pick" : ""} ${target ? "target" : ""} ${over === s && target ? "over" : ""}`} data-testid={`board-col-${s}`}
        aria-label={t("colLabel", { name: t(`s_${s}`), n: list.length, amount: $0(colCents(list)) })}
        onDragOver={(e) => { if (target) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOver(s); } }}
        onDragLeave={() => setOver((o) => (o === s ? null : o))}
        onDrop={(e) => { e.preventDefault(); if (drag && target) move(drag, s); setDrag(null); setOver(null); }}>
        <header className="tb-colh">{STAGE_ICON[s] && <EventIcon kind={STAGE_ICON[s]!} size="sm" />}<span>{t(`s_${s}`)}</span><span className="cap">{list.length}</span><span style={{ flex: 1 }} /><span className="cap num">{$0(colCents(list))}</span></header>
        <ul className="tb-list">
          {shown.map(card)}
          {target && <li className="tb-drop cap" aria-hidden="true">{s === "bill" ? t("dropBill") : t("drop")}</li>}
          {!list.length && !target && <li className="tb-empty cap">{t("empty")}</li>}
        </ul>
        {s === "paid" && list.length > 2 && <Button variant="ghost" size="sm" onClick={() => setMore(!more)} data-testid="board-more">{more ? t("showLess") : t("showMore", { n: list.length - 2 })}</Button>}
      </section>
    );
  };

  const dateBox = (
    <span className="tb-date">
      <Button aria-label={t("prevDay")} onClick={() => setDay(addDaysIso(day, -1))} data-testid="board-prev">‹</Button>
      <DatePicker label={t("day")} value={day} onChange={(v) => v && setDay(v)} data-testid="board-day" />
      <Button aria-label={t("nextDay")} onClick={() => setDay(addDaysIso(day, 1))} data-testid="board-next">›</Button>
    </span>
  );

  return (
    <div className="app tb-app">
      <LeftMenu active="Today" salonInitials={desk.salonName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()} me={desk.me.display_name[0]} />
      <div className="col">
        <TopBar title={t("title")} fact={t("fact", { n: total, amount: $0(paidSum) })}
          action={isToday ? <Button variant="primary" onClick={() => setWalkIn(true)} data-testid="board-walkin">{t("walkIn")}</Button> : undefined}>
          {wide && dateBox}
          {wide && <TodayViews value="board" day={day} />}
          <SyncPill />
        </TopBar>
        <OfflineBanner />
        {!wide && <div className="tb-tools">{dateBox}<TodayViews value="board" day={day} /></div>}
        <div className="tb-chips">
          <span className="tb-chiprow" role="group" aria-label={t("techs")}>
            <Chip on={!tech} onClick={() => setTech(null)}>{t("allTechs")}</Chip>
            {techs.map((s) => <Chip key={s.id} on={tech === s.id} onClick={() => setTech(tech === s.id ? null : s.id)}>{s.name}</Chip>)}
          </span>
          <span className="cap tb-hint">{isToday ? t("dragHint") : t("pastDay")}</span>
        </div>
        <nav className="tb-stages" aria-label={t("other")}>
          {STAGES.map((s) => {
            const n = forStaff(board[s], tech).length;
            return <button key={s} type="button" className={`tb-stage ${s === phoneStage ? "on" : ""} ${s === "here" && n ? "warn" : ""}`} aria-pressed={s === phoneStage}
              onClick={() => setPhoneStage(s)} data-testid={`board-stage-${s}`}>{STAGE_ICON[s] && <EventIcon kind={STAGE_ICON[s]!} size="glyph" />}<b className="num">{n}</b><span>{t(s === "here" ? "ss_here" : `s_${s}`)}</span></button>;
          })}
        </nav>
        <div className="tb-phonesum cap"><span>{t(`s_${phoneStage}`)} · {$0(colCents(forStaff(board[phoneStage], tech)))}</span></div>
        <Page width="full" className="tb-cols" data-testid="today-board">{STAGES.map(column)}</Page>
      </div>
      {seat && <SeatDrawer desk={desk} a={seat} order={turnOrder(staff, appts, Math.floor(nowSec / 60))} onClose={() => setSeat(null)}
        say={(s, undo) => say(s, undo)} />}
      {walkIn && <WalkInDrawer desk={desk} today={day} all={appts} onClose={() => setWalkIn(false)} say={(s) => say(s)} />}
      {toast && <Toast key={toast.text} onDone={() => setToast(null)} action={toast.undo ? { label: t("undo"), onClick: () => { toast.undo!(); setToast(null); } } : undefined}>{toast.text}</Toast>}
    </div>
  );
}
