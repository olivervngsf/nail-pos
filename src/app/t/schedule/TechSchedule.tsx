"use client";
// Tech app · My calendar (tech phone PR 3, Dec 14; was My schedule, Tech App board T2–T4): Day = the desk calendar for
// one tech (same blocks + colours, free slots with + Book, a quiet now line) and Week (clients + $ booked per day, how full).
// It is also where booking starts: + Book in the bar or on a free slot (the Book tab is gone). Tap a client → details (time, services, price, status, care note flag,
// client profile). Own bookings only, no client phone numbers.
import SlideLink from "@/components/SlideLink";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { sourceKind } from "@/lib/booking/sourceTag";
import { Button, Drawer, Segmented, Toast } from "@/components/kit";
import { formatCents } from "@/lib/money";
import { addDays, at, dayKey, fmtMin, lanes, minutesOf } from "@/lib/booking/grid";
import { weekStart, isoDay } from "@/lib/closeday";
import type { Appt } from "@/lib/booking/appts";
import { TechShell, useTechMe } from "../tech";
import { KIND_CLASS, canDrag, dropAt, floorMin, fmtMins, freeSlots, gridHours, lockOf, minsSince, snap15, stretchTo, techKind } from "@/lib/booking/techday";
import { bookPowers, type BookPowers } from "@/lib/booking/bookPowers";
import { putAppt, pullAppts } from "@/lib/booking/appts";
import { rpc } from "@/lib/auth";
import { markMine } from "../TechNews";
import { TechBookPanel, type TechDraft } from "./TechBookPanel";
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
  // What a tech may do on the shared booking panel + calendar (one table for every role: bookPowers).
  const powers = bookPowers(me?.role ?? "tech", perms, me?.id);
  const mayBook = !!me && powers.book;
  // One line at the bottom after a booking / move / stretch (Undo for 8 s). Also handed back from the Book steps.
  const [say, setSay] = useState<{ text: string; undo?: () => void } | null>(null);
  const tb = useTranslations("staffBook");
  const tk = useTranslations("techBook");
  const undoBook = async (id: string) => {
    setSay(null);
    try { await undoTechBooking(me, id); setSay({ text: tb("undone") }); } catch { setSay({ text: tb("offline") }); }
  };
  useEffect(() => {
    try {
      const v = sessionStorage.getItem(SAY_KEY);
      if (v) { sessionStorage.removeItem(SAY_KEY); const x = JSON.parse(v) as { text: string; undo?: string }; setSay({ text: x.text, undo: x.undo ? () => void undoBook(x.undo!) : undefined }); }
    } catch { /* private mode */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (!say) return; const h = setTimeout(() => setSay(null), say.undo ? 8000 : 4000); return () => clearTimeout(h); }, [say]);
  // New booking: the shared panel opens right here at the time tapped / dragged (+ Book = the next free time).
  const [draft, setDraft] = useState<TechDraft | null>(null);
  const first = (a: Appt) => (a.client?.name || t("walkIn")).split(" ")[0];
  const refresh = () => { if (me?.live) void pullAppts(me.salonId, at(day, 0), at(shift(day, 1), 0)).catch(() => {}); };
  const reason = (r?: string) => tb(r === "paid" ? "lockPaid" : r === "started" ? "lockStarted" : r === "off" ? "lockOff" : r === "gone" ? "gone" : "taken");
  // Move my own booking to a new start (same length): staff_appt_change re-checks the time under a lock.
  const moveTo = async (a: Appt, start: number, undo = true): Promise<void> => {
    const old = minutesOf(a.start), len = minutesOf(a.end) - old;
    try {
      if (me?.live) {
        markMine(a.id);
        const r = await rpc<{ ok: boolean; reason?: string }>("staff_appt_change", { p: { id: a.id, day, start } });
        if (!r.ok) { setSay({ text: reason(r.reason) }); return; }
        refresh();
      } else putAppt({ ...a, start: at(day, start), end: at(day, start + len) });
      setSay({ text: tk("moved", { name: first(a), time: fmtMin(start) }), undo: undo ? () => { setSay(null); void moveTo({ ...a, start: at(day, start), end: at(day, start + len) }, old, false); } : undefined });
    } catch { setSay({ text: tk("offline") }); }
  };
  // Stretch my own booking's end (tech_set_end: never before now, at most 8h).
  const stretch = async (a: Appt, end: number, undo = true): Promise<void> => {
    const old = minutesOf(a.end);
    try {
      if (me?.live) {
        markMine(a.id);
        await rpc("tech_set_end", { p_appt: a.id, p_end: at(day, end) });
        refresh();
      } else putAppt({ ...a, end: at(day, end) });
      setSay({ text: tk("stretched", { name: first(a), time: fmtMin(end) }), undo: undo ? () => { setSay(null); void stretch({ ...a, end: at(day, end) }, old, false); } : undefined });
    } catch (e) { setSay({ text: (e as Error).message || tk("offline") }); }
  };
  const nextFree = () => { const f = floorMin(day, Date.now()); return Math.max(f ?? 9 * 60, 9 * 60); };

  return (
    <TechShell title={t("tab_schedule")} me={me} err={err}
      action={mayBook ? <button type="button" className="btn sm" onClick={() => setDraft({ day: day < isoDay() ? isoDay() : day, start: nextFree() })} data-testid="cal-book">{t("bookPlus")}</button> : null}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Segmented label={t("view")} value={view} onChange={setView} options={[{ value: "day", label: t("day") }, { value: "week", label: t("week") }]} />
        <span style={{ flex: 1 }} />
        <Button size="sm" className="tc-arrow" aria-label={t("before")} onClick={() => setDay(shift(day, view === "day" ? -1 : -7))}>‹</Button>
        <Button size="sm" onClick={() => setDay(isoDay())}>{t("today")}</Button>
        <Button size="sm" className="tc-arrow" aria-label={t("after")} onClick={() => setDay(shift(day, view === "day" ? 1 : 7))}>›</Button>
      </div>
      {view === "day"
        ? <Swipe onPrev={() => setDay(shift(day, -1))} onNext={() => setDay(shift(day, 1))}><Day day={day} list={list} onOpen={setOpenId} powers={powers}
            onNew={(m) => setDraft({ day, start: m })} onMove={(a, s) => void moveTo(a, s)} onStretch={(a, e) => void stretch(a, e)} say={(text) => setSay({ text })} /></Swipe>
        : <Week start={wk} list={list} onPick={(d) => { setDay(d); setView("day"); }} />}
      {open && <Details a={open} me={me} onClose={() => setOpenId(null)} />}
      {draft && me && <TechBookPanel me={me} draft={draft} onClose={() => setDraft(null)}
        onBooked={(id, name, when) => { setDraft(null); setDay(draft.day); setSay({ text: tk("booked", { name, when }), undo: () => void undoBook(id) }); }} />}
      {say && <Toast action={say.undo ? { label: tb("undo"), onClick: say.undo } : undefined}>{say.text}</Toast>}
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
const DEAD = ["canceled", "no_show", "walked_out"];

type Drag =
  | { kind: "new"; a: number; b: number }
  | { kind: "move"; id: string; y0: number; start: number; end: number; dy: number; moved: boolean }
  | { kind: "stretch"; id: string; y0: number; start: number; end: number; dy: number };

/** My calendar (tech phone PR 3 + 6, board 8A): the desk calendar, one column, only my bookings, and it works like the
 *  desk's (PR 6, Dec 14, Oliver): tap empty time = New booking at that time (the shared booking panel); mouse: press and
 *  drag down to pick the length; touch: hold ~0.45 s, then drag. My own upcoming bookings (Roles: Change own) move by
 *  hold + drag and stretch by their bottom grip; each change says what happened with Undo. Scrolling never books or moves.
 *  Same blocks + colours as the salon iPad (blue = in the chair with its light, orange light = over time, amber =
 *  finished, red stripes = not confirmed), free time as a dashed slot with + Book, a quiet now line. */
function Day({ day, list, onOpen, powers, onNew, onMove, onStretch, say }: { day: string; list: Appt[]; onOpen: (id: string) => void; powers: BookPowers;
  onNew: (m: number) => void; onMove: (a: Appt, start: number) => void; onStretch: (a: Appt, end: number) => void; say: (s: string) => void }) {
  const t = useTranslations("tech");
  const tb = useTranslations("techBook");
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

  // ── tap / drag, like the desk calendar ──
  const grid = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const floor = floorMin(day, now);
  const minAt = (clientY: number) => { const r = grid.current!.getBoundingClientRect(); return h0 * 60 + (clientY - r.top) / PXM; };
  const hold = useRef<{ timer?: ReturnType<typeof setTimeout>; x: number; y: number; fired: boolean; tap?: () => void; pid: number } | null>(null);
  const stopScroll = useCallback((ev: TouchEvent) => { if (ev.cancelable) ev.preventDefault(); }, []);
  const holdStart = (e: React.PointerEvent, fire: () => void, tap?: () => void) => {
    const h: NonNullable<typeof hold.current> = { x: e.clientX, y: e.clientY, fired: false, tap, pid: e.pointerId };
    h.timer = setTimeout(() => {
      h.fired = true;
      navigator.vibrate?.(15);
      try { grid.current?.setPointerCapture(h.pid); } catch { /* pointer already gone */ }
      document.addEventListener("touchmove", stopScroll, { passive: false });
      fire();
    }, 450);
    hold.current = h;
  };
  const holdEnd = () => { const h = hold.current; hold.current = null; if (h?.timer) clearTimeout(h.timer); document.removeEventListener("touchmove", stopScroll); return h; };
  useEffect(() => () => document.removeEventListener("touchmove", stopScroll), [stopScroll]);
  const newAt = (m: number) => {
    if (!powers.book) return;
    if (floor === null || m < floor) { say(tb("past")); return; }
    onNew(m);
  };
  const onGridDown = (e: React.PointerEvent) => {
    if (e.button === 2 || !powers.book) return;
    if ((e.target as HTMLElement).closest(".cb, .tc-book")) return;
    const m = snap15(minAt(e.clientY) - 7);
    if (e.pointerType === "touch") { holdStart(e, () => setDrag({ kind: "new", a: m, b: m + 45 }), () => newAt(m)); return; }
    grid.current!.setPointerCapture(e.pointerId);
    setDrag({ kind: "new", a: m, b: m + 15 });
  };
  const onBlockDown = (e: React.PointerEvent, a: Appt) => {
    if (e.button === 2) return;
    e.stopPropagation();
    const movable = powers.move !== "none" && canDrag(a, now, true);
    if (!movable) { if (e.pointerType === "touch") holdStart(e, () => say(tb("notMovable")), () => onOpen(a.id)); else onOpen(a.id); return; }
    const s = minutesOf(a.start), en = minutesOf(a.end);
    const d0: Drag = (e.target as HTMLElement).classList.contains("cb-rs")
      ? { kind: "stretch", id: a.id, y0: e.clientY, start: s, end: en, dy: 0 }
      : { kind: "move", id: a.id, y0: e.clientY, start: s, end: en, dy: 0, moved: false };
    if (e.pointerType === "touch") { holdStart(e, () => setDrag(d0), () => onOpen(a.id)); return; }
    grid.current!.setPointerCapture(e.pointerId);
    setDrag(d0);
  };
  const onMoveP = (e: React.PointerEvent) => {
    const h = hold.current;
    if (h && !h.fired) { if (Math.abs(e.clientX - h.x) + Math.abs(e.clientY - h.y) > 10) holdEnd(); return; }
    if (!drag) return;
    if (drag.kind === "new") setDrag({ ...drag, b: Math.max(drag.a + 15, snap15(minAt(e.clientY))) });
    else if (drag.kind === "move") setDrag({ ...drag, dy: (e.clientY - drag.y0) / PXM, moved: drag.moved || Math.abs(e.clientY - drag.y0) > 4 });
    else setDrag({ ...drag, dy: (e.clientY - drag.y0) / PXM });
  };
  const spans = (skip: string) => list.filter((x) => x.id !== skip && !DEAD.includes(x.status)).map((x) => ({ id: x.id, start: minutesOf(x.start), end: minutesOf(x.end) }));
  const nameOf = (id?: string) => { const x = list.find((z) => z.id === id); return x?.status === "blocked" ? tb("brk") : x?.client?.name || t("walkIn"); };
  const onUp = () => {
    const h = holdEnd();
    if (h && !h.fired) { setDrag(null); h.tap?.(); return; }
    const d = drag;
    setDrag(null);
    if (!d) return;
    if (d.kind === "new") { newAt(d.a); return; }
    const a = list.find((x) => x.id === d.id);
    if (!a) return;
    if (d.kind === "move") {
      if (!d.moved) { onOpen(a.id); return; }
      const r = dropAt({ id: a.id, start: d.start, end: d.end }, d.dy, spans(a.id), floor ?? 0);
      if (r.start === d.start) return;
      if (r.hits) { say(tb("runsInto", { name: nameOf(r.hits.id), time: fmtMin(r.hits.start) })); return; }
      onMove(a, r.start);
    } else {
      const r = stretchTo({ id: a.id, start: d.start, end: d.end }, d.dy, spans(a.id), floor ?? 0);
      if (r.end === d.end) return;
      if (r.hits) { say(tb("runsInto", { name: nameOf(r.hits.id), time: fmtMin(r.hits.start) })); return; }
      onStretch(a, r.end);
    }
  };
  const live = (a: Appt): { top: number; bottom: number } => {
    const top = y(new Date(a.start).getTime()), bottom = y(new Date(a.end).getTime());
    if (!drag || drag.kind === "new" || drag.id !== a.id) return { top, bottom };
    if (drag.kind === "move") { const r = dropAt({ id: a.id, start: drag.start, end: drag.end }, drag.dy, [], floor ?? 0); return { top: (r.start - h0 * 60) * PXM, bottom: (r.end - h0 * 60) * PXM }; }
    const r = stretchTo({ id: a.id, start: drag.start, end: drag.end }, drag.dy, [], floor ?? 0);
    return { top, bottom: (r.end - h0 * 60) * PXM };
  };

  return <>
    <b className="tc-title" data-testid="day-title">{isToday ? `${t("today")} · ` : ""}{dayLabel(day, { weekday: "short", month: "short", day: "numeric" })} · {t("clientsN", { n: clients.length })}{booked ? ` · ${$(booked).replace(/\.00$/, "")}` : ""}{free.length ? ` · ${t("freeN", { n: free.length })}` : ""}</b>
    {clients.length === 0 && <p className="cap">{t("noClients")}</p>}
    {powers.book && !past && <p className="cap tc-hint" data-testid="tc-hint">{tb("tapHint")}</p>}
    <div ref={grid} className={`tc-grid${powers.book && !past ? " can-book" : ""}`} data-testid="my-day" style={{ height: (h1 - h0) * 60 * PXM }}
      onPointerDown={onGridDown} onPointerMove={onMoveP} onPointerUp={onUp}
      onPointerCancel={() => { if (hold.current?.fired) return; holdEnd(); setDrag(null); }}>
      {Array.from({ length: h1 - h0 }, (_, i) => <div key={i} className="tc-hr" style={{ top: i * 60 * PXM }}><span>{hourLabel(h0 + i)}</span></div>)}
      {free.map((f) => {
        const m = Math.round((f.from - base) / 60000);
        return <div key={f.from} className="tc-free" style={{ top: y(f.from) + 2, height: Math.max(28, y(f.to) - y(f.from) - 4) }} data-testid="free-gap">
          <span className="cap">{t("freeSlot", { from: clock(f.from), to: clock(f.to) })}</span>
          {powers.book && <button type="button" className="btn sm tc-book" onClick={() => newAt(m)} data-testid="free-book">{t("bookPlus")}</button>}
        </div>;
      })}
      {list.map((a) => { const p = live(a); return <Block key={a.id} a={a} now={isToday ? now : undefined} top={p.top} bottom={p.bottom} lane={ln[a.id]}
        dragging={!!drag && drag.kind !== "new" && drag.id === a.id} movable={powers.move !== "none" && canDrag(a, now, true)}
        onOpen={onOpen} onDown={(e) => onBlockDown(e, a)} />; })}
      {drag?.kind === "new" && <div className="cb ghost" data-testid="tc-ghost" style={{ top: (drag.a - h0 * 60) * PXM + 2, height: Math.max(24, (drag.b - drag.a) * PXM - 4) }}><b>{fmtMin(drag.a)} – {fmtMin(drag.b)}</b></div>}
      {isToday && now >= base + h0 * 3600000 && now <= base + h1 * 3600000 && (
        <div ref={nowRef} className="tc-now" style={{ top: y(now) }} data-testid="now-line" role="separator" aria-label={t("nowLine", { time: clock(now) })}><span>{clock(now)}</span><i /></div>
      )}
    </div>
  </>;
}

function Block({ a, now, top, bottom, lane, onOpen, onDown, dragging, movable }: { a: Appt; now?: number; top: number; bottom: number; lane?: { lane: number; lanes: number }; onOpen: (id: string) => void;
  onDown: (e: React.PointerEvent) => void; dragging: boolean; movable: boolean }) {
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
    <div role="button" tabIndex={0} className={`cb ${KIND_CLASS[k]}${h < 36 ? " xs" : h < 50 ? " mid" : ""}${dragging ? " drag" : ""}${movable ? " can-move" : ""}`} data-testid="my-appt" data-kind={k} data-name={a.client?.name ?? ""}
      style={{ top: top + 2, height: h, ...side, ...(k === "chair" ? { "--used": `${Math.min(100, Math.round((inFor / Math.max(1, mins)) * 100))}%` } as React.CSSProperties : {}) }}
      onPointerDown={onDown} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(a.id); } }}
      aria-label={`${timeOf(a.start)} ${a.status === "blocked" ? t("brk") : a.client?.name || t("walkIn")} · ${status}`}>
      <b>{a.status === "blocked" ? t("brk") : <>{a.client?.care ? "▲ " : ""}{a.client?.name || t("walkIn")}</>}</b>
      {k !== "blocked" && <span className="m">{timeOf(a.start)} · {svcNames(a)}</span>}
      <span className="s">{status}</span>
      {movable && <span className="cb-rs" aria-hidden data-testid="tc-grip" />}
      {k === "chair" && <span className="trace-over" aria-hidden data-testid="trace-chair" />}
      {k === "late" && <span className="trace-over late" aria-hidden data-testid="trace-over" />}
    </div>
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

/** Booking details sheet. Shared by Calendar and Home (Oliver, Dec 15: tapping the next client on Home must not jump to
 *  Calendar). `from="home"` = Change / Cancel / Add come back to Home (DESIGN.md F3). */
export function Details({ a, me, onClose, from = "cal" }: { a: Appt; me: TechMe | null; onClose: () => void; from?: "cal" | "home" }) {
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
      {upsell && <SlideLink className="btn primary block" href={`/t/ticket/${upsell}${from === "cal" ? `?from=cal&d=${isoDay(new Date(a.start))}` : ""}`} data-testid="sched-add">{t("addService")}</SlideLink>}
      {me && canStart(a) && <StartButton me={me} a={a} testId="sched-start" from={from === "cal" ? `from=cal&d=${isoDay(new Date(a.start))}` : undefined} />}
      {!lock && mayEdit && <Link className={`btn block ${me && canStart(a) ? "" : "primary"}`} href={`/t/book?open=${a.id}${from === "home" ? "&from=home" : ""}`} data-testid="sched-change">{tb("change")}</Link>}
      {!lock && mayCancel && <Link className="btn block sb-danger" href={`/t/book?open=${a.id}&cancel=1${from === "home" ? "&from=home" : ""}`} data-testid="sched-cancel">{tb("cancelBtn")}</Link>}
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
