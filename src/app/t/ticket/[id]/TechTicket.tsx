"use client";
// Tech scans the ticket slip QR → this page on their phone: tap the services they did; they go on the ticket
// under their name. Front desk sees them appear and charges. (Ticket slip flow.)
// Ready for bill (Dec 13, Oliver + Elang): while the client is in the chair the tech adds upsells freely; "Finish
// desk" then locks the ticket for techs (database: tech_ready / _tech_ticket_open). Only the desk can reopen it.
// Trust + time (Dec 14, Oliver, tech phone 2/5): every change saves on its own through the outbox (works offline),
// each line says "Saving…" then "✓ Desk has it · You · 2:41 PM", 5 s Undo after an add, the same service twice asks
// first and shows as ×2, services add their minutes to the booking, and "Ends ~2:45 PM" has − 15 / + 15 with a
// warning when it runs into the next client (we never move the next booking). Only Finish pings the desk.
import { slideGo } from "@/lib/slideNav";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLivePull } from "@/lib/live";
import { useRouter, useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Avatar, Button, Dialog, DrawCheck, ListCard, ListRow, PhoneBar, Toast } from "@/components/kit";
import { getSupabase } from "@/lib/supabase/client";
import { SMS_ON, isSignedIn, rpc } from "@/lib/auth";
import { formatCents as $, parseDollars } from "@/lib/money";
import { DEMO_DESK } from "@/lib/desk";
import { patchLocal } from "@/lib/checkout/store";
import { readTop, saveUse, topIds, type TopCounts } from "@/lib/techTop";
import { enqueue, getState, subscribe } from "@/lib/offline/outbox";
import { alreadyOn, clashMin, groupLines, nameOk, nudgeEnd, stretchEnd } from "@/lib/techTicket";
import Link from "next/link";
import { allAppts } from "@/lib/booking/appts";
import { can, useRolePerms } from "@/lib/roles";
import { ReasonDialog, TicketRule, useReasonWord } from "@/components/CancelParts";
import { mmss, undoLeft } from "@/lib/checkout/cancel";

type Line = { id: string; name: string; cents: number; staff_id: string | null; staff: string | null; minutes?: number; added_at?: string | null; phone?: boolean; service_id?: string | null; pending?: boolean };
type Tip = { cash_cents: number; card_cents: number; fee_cents: number };
type Appt = { id: string; start: string; end: string; canEdit: boolean; next: { start: string; client: string } | null };
type T = { id: string; number: number; status: string; paid_at: string | null; ready_at?: string | null; ready_by?: string | null;
  created_at?: string; started_by_me?: boolean; canceled_at?: string | null; cancel_reason?: string | null; canceled_by?: string | null; cancel_ask_at?: string | null; cancel_ask_reason?: string | null; salon_id: string; me: string | null; client: string | null; salon: string; my_tip: Tip | null; appt?: Appt | null; lines: Line[] };
type Svc = { id: string; category: string; name: string; minutes: number; price_cents: number; price_from: boolean };
const MIN = 60_000;

export default function TechTicket({ id }: { id: string }) {
  const t = useTranslations("slip");
  const tc = useTranslations("cancel");
  const word = useReasonWord();
  const f = useFormatter();
  const router = useRouter();
  const params = useSearchParams();
  // Back goes where the tech came from (Oliver, Dec 15): Calendar (?from=cal&d=day) or Home.
  const from = params.get("from");
  const fromCal = from === "cal";
  const fromEarn = from === "earn"; // opened from Earnings = look only (Oliver, Dec 15)
  const backTo = fromCal ? `/t/schedule${params.get("d") ? `?d=${params.get("d")}` : ""}` : fromEarn ? "/t/earnings" : "/t";
  const backWord = fromCal ? "backCal" : fromEarn ? "backEarn" : "backHome";
  const doneWord = fromCal ? "doneCal" : fromEarn ? "doneEarn" : "doneHome";
  const [tk, setTk] = useState<T | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [svc, setSvc] = useState<Svc[]>([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [undo, setUndo] = useState<{ id: string; name: string } | null>(null);
  const [cName, setCName] = useState("");
  const [cPrice, setCPrice] = useState("");
  const [asking, setAsking] = useState(false);
  const [dup, setDup] = useState<Svc | null>(null);
  const [askCancel, setAskCancel] = useState(false);
  const [undoStart, setUndoStart] = useState(false);
  const [top, setTop] = useState<TopCounts>({});
  // Saved on this phone, not on the server yet (adds shown as "Saving…", removes hidden, the new end time).
  const [pend, setPend] = useState<Line[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // Test copy: a sample ticket on this device (Kim + Rosa), so the flow can be tried without the live site.
  const demo = !SMS_ON;

  // Techs can't read tickets in general; tech_ticket shows just this one (no client phone).
  const load = useCallback(async () => {
    if (!SMS_ON) return undefined;
    try {
      const data = await rpc<T>("tech_ticket", { p_ticket: id });
      setTk(data);
      // What the server has now is no longer "Saving…".
      const have = new Set(data.lines.map((l) => l.id));
      setPend((p) => p.filter((l) => !have.has(l.id)));
      setGone((g) => g.filter((x) => have.has(x)));
      if (getState().pending === 0) setEndAt(null);
      return data;
    } catch { setErr(t("notFound")); return undefined; }
  }, [id, t]);

  useEffect(() => {
    if (demo) {
      const kim = DEMO_DESK.staff[0];
      setMe(kim.id);
      // Started from a booking on this device (Start on Home / My schedule): its client + booked services.
      let started: { client: string; services: { name: string; cents: number }[] } | null = null;
      try { started = JSON.parse(sessionStorage.getItem(`nailpos.demoStart.${id}`) ?? "null"); } catch { /* none */ }
      const n = Date.now();
      const fill = DEMO_DESK.services.find((s) => s.name === "Fill");
      // A paid sample ticket opened from Earnings (test copy): the line the Earnings row showed, read-only.
      if (id.startsWith("demo-paid-")) {
        let pl: { number: number; at: string; services: string; services_cents: number; tip_card_cents: number; tip_cash_cents: number } | null = null;
        try { pl = JSON.parse(sessionStorage.getItem(`nailpos.demoPaid.${id}`) ?? "null"); } catch { /* none */ }
        const names = (pl?.services ?? "Fill").split(/,\s*/);
        const each = Math.round((pl?.services_cents ?? 4000) / names.length);
        setTk({ id, number: pl?.number ?? (Number(id.slice(10)) || 1284), status: "paid", paid_at: pl?.at ?? new Date(n).toISOString(), ready_at: null, ready_by: null, salon_id: DEMO_DESK.salonId, me: kim.id,
          client: "Rosa", salon: DEMO_DESK.salonName, my_tip: { cash_cents: pl?.tip_cash_cents ?? 0, card_cents: pl?.tip_card_cents ?? 800, fee_cents: 0 }, appt: null,
          lines: names.map((nm, i) => ({ id: `demo-p${i}`, name: nm, cents: each, staff_id: kim.id, staff: kim.name, phone: false })) });
        setSvc([]);
        return;
      }
      setTk({ id, number: 1284, status: "open", paid_at: null, ready_at: null, ready_by: null, created_at: new Date(started ? n : n - 30 * MIN).toISOString(), started_by_me: !!started, salon_id: DEMO_DESK.salonId, me: kim.id, client: started?.client || "Rosa", salon: DEMO_DESK.salonName, my_tip: null,
        appt: { id: "demo-appt", start: new Date(n - 30 * MIN).toISOString(), end: new Date(Math.ceil((n + 15 * MIN) / (5 * MIN)) * 5 * MIN).toISOString(), canEdit: true,
          next: { start: new Date(Math.ceil((n + 45 * MIN) / (15 * MIN)) * 15 * MIN).toISOString(), client: "Mai" } },
        lines: started ? started.services.map((x, i) => ({ id: `demo-s${i}`, name: x.name, cents: x.cents, staff_id: kim.id, staff: kim.name, phone: false }))
          : [{ id: "demo-l1", name: "Fill", cents: 4000, staff_id: kim.id, staff: kim.name, service_id: fill?.id ?? null, minutes: fill?.minutes, phone: false }] });
      setSvc(DEMO_DESK.services.map((s) => ({ id: s.id, category: s.cat, name: s.name, minutes: s.minutes, price_cents: s.cents, price_from: s.priceFrom })));
      return;
    }
    void (async () => {
      if (!(await isSignedIn())) return router.replace(`/login?next=${encodeURIComponent(`/t/ticket/${id}`)}`);
      const x = await load();
      if (!x) return;
      if (!x.me) { setErr(t("notFound")); return; }
      setMe(x.me);
      const { data } = await getSupabase()!.from("services").select("id,category,name,minutes,price_cents,price_from").eq("salon_id", x.salon_id).is("archived_at", null).order("sort");
      setSvc((data ?? []) as Svc[]);
    })();
  }, [id, load, router, t, demo]);
  // Live: the desk adding, removing or charging this ticket shows on the phone within a second (5 s timer if the bell is down).
  useLivePull(tk?.salon_id, !demo && !!me && tk?.status === "open", () => void load(), ["tickets", "ticket_lines", "payments", "appointments"]);
  // When the outbox has sent everything, pull once so "Saving…" turns into "✓ Desk has it". A refusal says why.
  const lastErr = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (demo) return;
    let was = getState().pending;
    return subscribe((s) => {
      if (s.pending < was) void load();
      was = s.pending;
      if (s.lastError && s.lastError !== lastErr.current && /front desk|paid|not allowed|letters|before now/.test(s.lastError)) { say(why(new Error(s.lastError))); void load(); }
      lastErr.current = s.lastError;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, load]);
  // Undo of a wrong Start counts down by the second while it's possible; otherwise the clock ticks every 30 s.
  const undoSecs = tk ? undoLeft({ createdAt: tk.created_at ?? "1970-01-01", startedByMe: !!tk.started_by_me, open: tk.status === "open" && !tk.ready_at,
    added: tk.lines.some((l) => l.phone) || pend.length > 0 }, now) : 0;
  const undoOn = undoSecs > 0;
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), undoOn ? 1000 : 30_000); return () => clearInterval(i); }, [undoOn]);

  useEffect(() => { if (tk?.salon_id && me) setTop(readTop(tk.salon_id, me)); }, [tk?.salon_id, me]);
  // Home "Finish · $X" opens the ticket straight on the finish question (only while it can still be finished).
  const askedOnce = useRef(false);
  useEffect(() => {
    if (askedOnce.current || !tk || !me || params.get("finish") !== "1") return;
    askedOnce.current = true;
    if (tk.status === "open" && !tk.ready_at && tk.lines.some((l) => l.staff_id === me)) setAsking(true);
  }, [tk, me, params]);
  // The moment the desk charges it: one soft check (counted once per ticket on this page).
  const wasOpen = useRef<boolean | null>(null);
  const [justPaid, setJustPaid] = useState(false);
  useEffect(() => {
    if (!tk) return;
    if (wasOpen.current === true && tk.status === "paid") setJustPaid(true);
    wasOpen.current = tk.status === "open";
  }, [tk]);

  const say = (s: string) => { setUndo(null); setToast(s); };
  const offerUndo = (lineId: string, name: string) => {
    setToast("");
    setUndo({ id: lineId, name });
  };
  /** Plain words for a refused change (paid, or already sent to the front desk). */
  const why = (e: unknown) => {
    const m = (e as Error).message;
    return m.includes("front desk") ? t("readyLocked") : m.includes("paid") ? t("paid") : m.includes("letters") ? t("customBad") : m.includes("before now") ? t("timeFloor") : m;
  };

  // What the phone shows: the server's lines minus removes still sending, plus adds still sending.
  const lines: Line[] = tk ? [...tk.lines.filter((l) => !gone.includes(l.id)), ...pend.filter((p) => !tk.lines.some((l) => l.id === p.id))] : [];
  const appt = tk?.appt ?? null;
  // Rebook (PR 4): after Finish / Paid, book this client again (same services, same weekday + time in 3 weeks) when
  // the booking is on this phone and the owner lets techs book.
  const perms = useRolePerms(demo ? "demo" : tk?.salon_id ?? "", demo);
  const mayBook = !!me && can(perms, "tech", "tech.book", me);
  const rebookId = tk ? allAppts().find((a) => a.ticketId === tk.id)?.id ?? (appt && allAppts().some((a) => a.id === appt.id) ? appt.id : null) : null;
  const rebookBtn = mayBook && rebookId && tk && !fromEarn ? <Link className="btn primary block" style={{ marginTop: 10 }} href={`/t/book?rebook=${rebookId}`} data-testid="tk-rebook">{t("rebook", { name: (tk.client || t("walkIn")).split(" ")[0] })}</Link> : null;
  const startMs = appt ? Date.parse(appt.start) : 0;
  const curEnd = appt ? endAt ?? Date.parse(appt.end) : 0;
  const moveEnd = (deltaMin: number) => { if (appt) setEndAt(stretchEnd(curEnd, deltaMin, startMs, Date.now())); };

  const kimName = () => DEMO_DESK.staff[0].name;
  const addLine = async (l: Line, send: () => Promise<unknown>) => {
    setBusy(true);
    try {
      if (demo) setTk((x) => x && ({ ...x, lines: [...x.lines, { ...l, pending: false }] }));
      else { setPend((p) => [...p, l]); await send(); }
      moveEnd(l.minutes ?? 0);
      offerUndo(l.id, l.name);
    } catch (e) { say(why(e)); }
    setBusy(false);
  };
  const add = async (s: Svc, again = false) => {
    if (!tk || !me) return;
    if (!again && alreadyOn(lines.filter((l) => l.staff_id === me), s)) { setDup(s); return; }
    setDup(null);
    const line: Line = { id: crypto.randomUUID(), name: s.name, cents: s.price_cents, staff_id: me, staff: demo ? kimName() : null, minutes: s.minutes, service_id: s.id, phone: true, added_at: new Date().toISOString(), pending: true };
    await addLine(line, () => enqueue("tech.add", { ticket: id, line: line.id, service: s.id }));
    setTop(saveUse(tk.salon_id, me, s.id));
  };
  // Not on the menu: the tech types a name + price (logged with their name, desk can still change the price).
  const addCustom = async () => {
    const cents = parseDollars(cPrice);
    const name = cName.trim();
    if (!nameOk(name) || cents === null || cents > 100000) { say(t("customBad")); return; }
    const line: Line = { id: crypto.randomUUID(), name, cents, staff_id: me, staff: demo ? kimName() : null, minutes: 15, phone: true, added_at: new Date().toISOString(), pending: true };
    await addLine(line, () => enqueue("tech.custom", { ticket: id, line: line.id, name, cents, minutes: 15 }));
    setCName(""); setCPrice("");
  };
  const removeId = async (lineId: string) => {
    const l = lines.find((x) => x.id === lineId);
    if (!l) return;
    setUndo(null);
    if (demo) setTk((x) => x && ({ ...x, lines: x.lines.filter((y) => y.id !== lineId) }));
    else { setGone((g) => [...g, lineId]); await enqueue("tech.remove", { ticket: id, line: lineId }); }
    moveEnd(-(l.minutes ?? 0));
  };
  // − 15 / + 15: never before now, never moves the next client (only warns).
  const nudge = async (delta: number) => {
    if (!appt) return;
    const v = nudgeEnd(curEnd, delta, startMs, Date.now());
    if (v === null) { say(delta < 0 ? t("timeFloor") : t("timeMax")); return; }
    setEndAt(v);
    if (!demo) await enqueue("tech.end", { appt: appt.id, end: new Date(v).toISOString() });
  };
  // Done with the client: send to the front desk. After this the tech can't add or remove (the desk can reopen).
  const send = async () => {
    setBusy(true);
    try {
      if (demo) { const at = new Date().toISOString(); setTk((x) => x && ({ ...x, ready_at: at, ready_by: kimName() })); patchLocal(id, { readyAt: at, readyBy: kimName() }); }
      else { await rpc("tech_ready", { p_ticket: id }); await load(); }
      setAsking(false); say(t("sentToDesk"));
    } catch (e) { say(why(e)); }
    setBusy(false);
  };

  // Wrong client: undo my own Start (5 min, nothing added). The booking goes back on the calendar. Server = tech_undo_start.
  const doUndoStart = async (): Promise<string | null> => {
    try {
      if (demo) setTk((x) => x && ({ ...x, status: "voided", canceled_at: new Date().toISOString(), cancel_reason: "undo_start", canceled_by: kimName() }));
      else {
        const r = await rpc<{ ok: boolean; reason?: string }>("tech_undo_start", { p_ticket: id });
        if (!r?.ok) { await load(); return tc(`undoErr.${r?.reason === "late" || r?.reason === "added" || r?.reason === "closed" ? r.reason : "net"}`); }
        await load();
      }
      setUndoStart(false); say(tc("undone")); return null;
    } catch { return tc("undoErr.net"); }
  };
  // Only the front desk cancels: the tech asks with a reason (tech_cancel_ask). The desk gets a pop-up + a banner on the ticket.
  const doAsk = async (reason: string, note: string): Promise<string | null> => {
    try {
      if (demo) {
        const at = new Date().toISOString();
        setTk((x) => x && ({ ...x, cancel_ask_at: at, cancel_ask_reason: reason }));
        patchLocal(id, { cancelAsk: { at, by: kimName(), reason, note } }); // the desk's sample copy sees it too
      }
      else {
        const r = await rpc<{ ok: boolean; reason?: string }>("tech_cancel_ask", { p_ticket: id, p_reason: reason, p_note: note || null });
        if (!r?.ok) return r?.reason === "note" ? tc("errNote") : r?.reason === "closed" ? tc("undoErr.closed") : tc("askErr");
        await load();
      }
      setAskCancel(false); return null;
    } catch { return tc("askErr"); }
  };

  if (err) return <main className="phone tk-phone"><div className="pbody" style={{ paddingTop: 32 }}><div className="card pad"><b>{err}</b></div></div></main>;
  if (!tk) return <main className="phone tk-phone" aria-busy="true" />;

  const mine = lines.filter((l) => l.staff_id === me), others = lines.filter((l) => l.staff_id !== me);
  const groups = groupLines(mine);
  const open = tk.status === "open";
  const ready = open && !!tk.ready_at;
  const canEdit = open && !ready && !fromEarn;
  const total = lines.reduce((x, l) => x + Number(l.cents), 0);
  const hhmm = (ms: number | string) => f.dateTime(new Date(ms), { hour: "numeric", minute: "2-digit" });
  const list = svc.filter((s) => (s.name + " " + s.category).toLowerCase().includes(q.trim().toLowerCase()));
  const usual = topIds(top, svc.map((s) => s.id)).map((sid) => svc.find((s) => s.id === sid)!);
  // One list: the tech's usual first (tagged), then the rest of the menu. Minutes + price lined up on the right.
  const usualIds = new Set(usual.map((u) => u.id));
  const optRow = (s: Svc, test: string, isUsual = false) => (
    <button key={s.id} type="button" className="opt tk-opt" disabled={busy} data-testid={test} onClick={() => void add(s)}>
      <span className="g"><b style={{ fontWeight: 500 }}>{s.name}</b>{isUsual && <span className="tk-usual">{t("usualTag")}</span>}</span>
      {s.minutes > 0 && <span className="tk-min">{t("plusMin", { n: s.minutes })}</span>}
      <span className="num">{$(Number(s.price_cents))}{s.price_from ? "+" : ""}</span>
    </button>
  );
  // Who + when on each line: the phone's own adds say "You · 2:41 PM"; the desk's say "From the desk".
  const who = (l: Line) => l.phone ? (l.added_at ? t("byYouAt", { time: hhmm(l.added_at) }) : t("byYou")) : t("fromDesk");
  const clash = appt ? clashMin(curEnd, appt.next) : 0;
  const tip = tk.my_tip ? Number(tk.my_tip.cash_cents) + Number(tk.my_tip.card_cents) : 0;

  return (
    <main className="phone tk-phone">
      {/* Always a way back to the tech's Home (Oliver, Dec 14: after Start → Finish the tech was stuck here). */}
      <PhoneBar title={t("ticket", { n: tk.number })} left={<button type="button" className="btn ghost" data-testid="tk-back" onClick={() => slideGo("out", () => router.push(backTo))}>{t(backWord)}</button>} />
      <div className={`pbody${canEdit && mine.length > 0 ? " tk-has-bar" : ""}`}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Avatar name={tk.client || "?"} />
          <div style={{ flex: 1 }}><div className="h2">{tk.client || t("walkIn")}</div><div className="cap">{tk.salon}</div></div>
        </div>

        {/* Paid: one soft check + the tech's own tip, big (the money they came for). */}
        {tk.status === "paid" && <div className="tk-paid" data-testid="slip-closed">
          {justPaid ? <DrawCheck size={32} /> : <span className="tk-paid-ic" aria-hidden>✓</span>}
          <span className="g"><b>{t("paidAt", { time: tk.paid_at ? hhmm(tk.paid_at) : "" })}</b><span className="cap">{t("locked")}</span></span>
        </div>}
        {tk.status === "paid" && rebookBtn}
        {!open && tk.status !== "paid" && <div className="note" data-testid="slip-closed">
          <b>{tk.status === "refunded" ? t("refunded") : tk.canceled_by ? tc("techDone", { name: tk.canceled_by, reason: word(tk.cancel_reason) }) : tc("techDoneNoName", { reason: word(tk.cancel_reason) })}</b>
          <div className="cap">{t("locked")}</div>
          {tk.status === "voided" && <Button block style={{ marginTop: 10 }} onClick={() => slideGo("out", () => router.push(backTo))} data-testid="canceled-home">{t(doneWord)}</Button>}
        </div>}
        {open && tk.cancel_ask_at && <div className="note" data-testid="ask-sent">
          <b>{tc("askSent", { reason: word(tk.cancel_ask_reason) })}</b>
          <div className="cap">{tc("askHelp")}</div>
        </div>}
        {ready && <div className="note" data-testid="slip-ready">
          <b>{t("readyAt", { time: hhmm(tk.ready_at!), name: tk.ready_by ?? "" })}</b>
          <div className="cap">{t("readyLocked")}</div>
          {rebookBtn}
          <Button block style={{ marginTop: 10 }} onClick={() => slideGo("out", () => router.push(backTo))} data-testid="ready-home">{t(doneWord)}</Button>
        </div>}

        {/* Ends ~2:45 PM · Next: Mai at 3:00. − 15 / + 15 never before now; a clash warns, the next client never moves. */}
        {appt && open && <div className={`tk-time${clash > 0 ? " warn" : ""}`} data-testid="tk-time">
          <span className="g">
            <b data-testid="tk-ends">{t("endsAt", { time: hhmm(curEnd) })}</b>
            <span className="cap" data-testid="tk-next">{appt.next
              ? clash > 0 ? t("runsInto", { name: appt.next.client || t("nextClient"), time: hhmm(appt.next.start), n: clash }) : t("nextAt", { name: appt.next.client || t("nextClient"), time: hhmm(appt.next.start) })
              : t("noNext")}</span>
          </span>
          {canEdit && appt.canEdit && <span className="tk-step">
            <Button size="sm" aria-label={t("lessTime")} disabled={nudgeEnd(curEnd, -15, startMs, now) === null} onClick={() => void nudge(-15)} data-testid="time-less">− 15</Button>
            <Button size="sm" aria-label={t("moreTime")} onClick={() => void nudge(15)} data-testid="time-more">+ 15</Button>
          </span>}
        </div>}

        {/* Her money first (Oliver, Dec 17): her services total big, her tip a strong second line; other techs fold away below. */}
        {!open && <div className="tk-mine" data-testid="my-part">
          <span className="tk-mine-l">{t("yours")}</span>
          <span className="tk-mine-v num" data-testid="my-svc-total">{$(mine.reduce((x, l) => x + Number(l.cents), 0))}</span>
          <div className="tk-mine-rows">{groups.map((g) => <div key={g.key} className="tk-mine-row" data-testid="my-line"><span className="g">{g.name}{g.count > 1 && <span className="tk-x"> ×{g.count}</span>}</span><span className="num">{$(g.cents)}</span></div>)}</div>
          {tk.my_tip && <div className="tk-mine-tip" data-testid="my-tip">
            <span className="g"><span>{t("yourTip")}</span><span className="cap">{tip > 0 ? [
              Number(tk.my_tip.cash_cents) > 0 && t("tipCash", { amount: $(Number(tk.my_tip.cash_cents)) }),
              Number(tk.my_tip.card_cents) > 0 && t("tipCard", { amount: $(Number(tk.my_tip.card_cents)) }),
              Number(tk.my_tip.fee_cents) > 0 && t("tipFee", { amount: $(Number(tk.my_tip.fee_cents)) }),
            ].filter(Boolean).join(" · ") : t("noTip")}</span></span>
            <b className="num" data-testid="my-tip-amt">{$(tip)}</b>
          </div>}
        </div>}

        {open && <ListCard title={t("yours")} data-testid="my-lines">
          {groups.length ? groups.map((g) => (
            <ListRow key={g.key} data-testid="my-line"
              title={<>{g.name}{g.count > 1 && <span className="tk-x"> ×{g.count}</span>}</>}
              meta={<span className={`tk-who${g.pending ? " wait" : ""}`} data-testid="line-who">{g.pending ? t("saving") : <>{open && <span className="tk-has">{t("deskHas")}</span>}{open ? " · " : ""}{who(g.first)}</>}</span>}
              value={$(g.cents)}
              trail={canEdit ? <Button size="sm" variant="ghost" aria-label={t("remove", { name: g.name })} disabled={busy} onClick={() => void removeId(g.ids[0])}>✕</Button> : undefined} />
          )) : <ListRow title={<span className="cap">{t("noneYet")}</span>} />}
        </ListCard>}

        {others.length > 0 && <details className="tk-others" data-testid="other-lines">
          <summary><span className="g">{t("others")}</span><span className="cap">{[...new Set(others.map((l) => l.staff ?? t("noTech")))].join(", ")} · {$(others.reduce((x, l) => x + Number(l.cents), 0))}</span></summary>
          <div className="tk-others-list">{others.map((l) => <div key={l.id} className="tk-other"><span className="g">{l.name}<span className="cap">{l.staff ?? t("noTech")}</span></span><span className="num">{$(Number(l.cents))}</span></div>)}</div>
        </details>}

        {canEdit && <>
          <h3 className="tk-h">{t("addH")}</h3>
          <input className="inp" placeholder={t("search")} aria-label={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
          {!q.trim() && usual.length > 0 && <div className="group" data-testid="usual">{usual.map((s) => optRow(s, `usual-${s.name}`, true))}</div>}
          <div className="group">{list.filter((s) => q.trim() || !usualIds.has(s.id)).map((s) => optRow(s, `add-${s.name}`, usualIds.has(s.id)))}</div>
          <h3 className="tk-h">{t("customTitle")}</h3>
          <div className="group" style={{ padding: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input className="inp" style={{ flex: "2 1 160px" }} placeholder={t("customName")} aria-label={t("customName")} maxLength={60} value={cName} onChange={(e) => setCName(e.target.value)} data-testid="custom-name" />
            <input className="inp num" style={{ flex: "1 1 90px" }} inputMode="decimal" placeholder="$0.00" aria-label={t("customPrice")} value={cPrice} onChange={(e) => setCPrice(e.target.value)} data-testid="custom-price" />
            <Button disabled={busy || !nameOk(cName) || !cPrice.trim()} onClick={() => void addCustom()} data-testid="custom-add">{t("customAdd")}</Button>
          </div>
          {cName.trim() !== "" && !nameOk(cName) && <p className="cap" style={{ margin: "4px 0 0" }} data-testid="custom-hint">{t("customHint")}</p>}
        </>}

        {/* Wrong ticket? Far from Finish, quiet (T3). Undo my Start for 5 min; after that only the desk cancels, so I ask. */}
        {open && !fromEarn && (undoSecs > 0 || !tk.cancel_ask_at) && <div className="tk-cancel">
          {undoSecs > 0
            ? <Button variant="ghost" className="ad-danger" data-testid="undo-start" onClick={() => setUndoStart(true)}>{tc("undoBtn", { left: mmss(undoSecs) })}</Button>
            : <Button variant="ghost" className="ad-danger" data-testid="ask-cancel" onClick={() => setAskCancel(true)}>{tc("askBtn")}</Button>}
        </div>}
        {!fromEarn && <TicketRule />}
      </div>
      {/* Finish sits at the bottom with the running total: the one dark button on this page, and the only ping to the desk. */}
      {canEdit && mine.length > 0 && <div className="tk-bar" data-testid="tk-bar"><div className="tk-bar-in">
        <span className="g"><span className="cap">{t("nServices", { n: mine.length })}</span><b>{$(total)}</b></span>
        <Button variant="primary" disabled={busy} onClick={() => setAsking(true)} data-testid="send-desk">{t("sendDesk")}</Button>
      </div></div>}
      {asking && <Dialog title={t("sendAsk", { amount: $(total) })} onClose={() => setAsking(false)} testId="send-ask"
        footer={<><Button disabled={busy} onClick={() => setAsking(false)} data-testid="send-no">{t("sendNo")}</Button><Button variant="primary" disabled={busy} onClick={() => void send()} data-testid="send-yes">{t("sendYes")}</Button></>}>
        <p className="cap" style={{ margin: 0 }}>{t("sendAskSub")}</p>
      </Dialog>}
      {undoStart && <Dialog title={tc("undoTitle")} onClose={() => setUndoStart(false)} testId="undo-dlg" help={tc("undoHelp")}
        footer={<><Button variant="primary" block className="ad-danger-yes" disabled={busy} data-testid="undo-yes" onClick={async () => { setBusy(true); const e = await doUndoStart(); setBusy(false); if (e) { setUndoStart(false); say(e); } }}>{tc("undoYes")}</Button>
          <Button block onClick={() => setUndoStart(false)} data-testid="undo-no">{tc("keep")}</Button></>} />}
      {askCancel && <ReasonDialog kind="ask" title={tc("askBtn")} onClose={() => setAskCancel(false)} onSend={doAsk} />}
      {dup && <Dialog title={t("dupAsk", { name: dup.name })} onClose={() => setDup(null)} testId="dup-ask"
        footer={<><Button onClick={() => setDup(null)} data-testid="dup-no">{t("dupNo")}</Button><Button variant="primary" onClick={() => void add(dup, true)} data-testid="dup-yes">{t("dupYes")}</Button></>}>
        <p className="cap" style={{ margin: 0 }}>{t("dupSub")}</p>
      </Dialog>}
      {undo && <Toast key={undo.id} onDone={() => setUndo(null)} action={{ label: t("undo"), onClick: () => void removeId(undo.id) }}>{t("added", { name: undo.name })}</Toast>}
      {toast && !undo && <Toast onDone={() => setToast("")}>{toast}</Toast>}
    </main>
  );
}
