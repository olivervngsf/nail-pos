"use client";
// Tech app · Home (Tech App board T1): hello + clock in/out, today so far (own money only), who is in my chair now,
// my next client, quick tiles. Bookings and money are this tech's own only.
import SlideLink from "@/components/SlideLink";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { rpc } from "@/lib/auth";
import { useLang } from "@/components/AppProviders";
import { phoneClock, refusal } from "@/lib/clockrule";
import { Avatar, Button, Card, Toast } from "@/components/kit";
import { formatCents } from "@/lib/money";
import { isoDay } from "@/lib/closeday";
import { TechShell, useTechMe } from "./tech";
import { fmtMins, minsSince, minsUntil } from "@/lib/booking/techday";
import { SAY_KEY, canStart, svcCents, svcNames, timeOf, useMyAppts, useMyEarnings, useNow } from "./data";
import { Details } from "./schedule/TechSchedule";
import { StartButton } from "./StartButton";

type Staff = { membership_id: string; clocked_in: boolean; last_clock: string | null };
const $ = formatCents;

/** Clock in/out state, kept while the app is open so Home opens with it (refreshed behind). */
const clockMem = new Map<string, Staff | null>();

export default function TechHome() {
  const t = useTranslations("tech");
  const { me, err } = useTechMe();
  const [clock, setClockState] = useState<Staff | null>(() => (me?.live && clockMem.get(me.id)) || null);
  const setClock = useCallback((v: Staff | null | ((c: Staff | null) => Staff | null)) => setClockState((c) => {
    const n = typeof v === "function" ? v(c) : v;
    if (me?.live) clockMem.set(me.id, n);
    return n;
  }), [me]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [why, setWhy] = useState("");
  const { lang } = useLang();
  const say = (s: string) => { setToast(s); };
  const [openId, setOpenId] = useState<string | null>(null);
  // Back from Change / Cancel opened on Home: show the result line here too.
  useEffect(() => {
    try { const v = sessionStorage.getItem(SAY_KEY); if (v) { sessionStorage.removeItem(SAY_KEY); say((JSON.parse(v) as { text: string }).text); } } catch { /* private mode */ }
     
  }, []);

  const loadClock = useCallback(async () => {
    if (!me) return;
    if (!me.live) { setClock((c) => c ?? { membership_id: me.id, clocked_in: true, last_clock: new Date(new Date().setHours(9, 2, 0, 0)).toISOString() }); return; }
    if (clockMem.has(me.id)) setClock(clockMem.get(me.id) ?? null);
    const list = await rpc<Staff[]>("today_staff", { p_salon: me.salonId });
    setClock(list.find((s) => s.membership_id === me.id) ?? null);
  }, [me, setClock]);
  useEffect(() => { void loadClock().catch(() => {}); }, [loadClock]);

  const today = isoDay();
  const day = useMyAppts(me, today, 1);
  const todayRange = useMemo(() => ({ from: today, to: today }), [today]);
  const todayEarn = useMyEarnings(me, todayRange);
  const now = useNow();
  const inChair = useMemo(() => day.find((a) => a.status === "arrived" && a.ticketStatus !== "paid"), [day]);
  const openAppt = openId ? day.find((a) => a.id === openId) ?? null : null;
  const next = useMemo(() => day.find((a) => (a.status === "booked" || a.status === "confirmed") && new Date(a.end).getTime() > now), [day, now]);

  const doClock = async () => {
    if (!me) return;
    setBusy(true);
    try {
      const out = !!clock?.clocked_in;
      setWhy("");
      if (me.live) {
        // Server checks the salon's clock-in rule (salon Wi-Fi / QR at the salon); refused = shown here + logged.
        const r = await phoneClock(me.salonId, out ? "out" : "in");
        if (!r.ok) { setWhy(refusal(r, lang === "vi")); setBusy(false); return; }
        await loadClock();
      } else setClock({ membership_id: me.id, clocked_in: !out, last_clock: new Date().toISOString() });
      say(out ? t("clockedOut") : t("clockedIn"));
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };

  const first = me?.name.split(" ")[0] ?? "";
  const tips = todayEarn ? todayEarn.tips_card_cents + todayEarn.tips_cash_cents : 0;
  return (
    <TechShell title={t("tab_home")} me={me} err={err}>
      {me && <>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar name={me.name} />
          <div style={{ flex: 1 }}>
            <b style={{ fontSize: 17 }}>{t("hi", { name: first })}</b>
            <span className="cap" style={{ display: "block" }} data-testid="clock-state">
              {clock?.clocked_in ? t("clockedInAt", { time: clock.last_clock ? timeOf(clock.last_clock) : "" }) : clock?.last_clock ? t("outAt", { time: timeOf(clock.last_clock) }) : t("notIn")}
            </span>
          </div>
          <Button size="sm" variant={clock?.clocked_in ? "default" : "primary"} disabled={busy} data-testid="clock" onClick={() => void doClock()}>
            {clock?.clocked_in ? t("clockOut") : t("clockIn")}
          </Button>
        </div>

        {why && <div className="note" data-testid="clock-why">{why}</div>}

        {/* Working on someone = top. Finished = the desk's job now (Oliver, Dec 15): a quiet line UNDER the next client. */}
        {inChair && !inChair.ticketReady && <InChair name={inChair.client?.name?.trim() || t("walkIn")} what={svcNames(inChair)} start={inChair.arrivedAt ?? inChair.start} planned={(new Date(inChair.end).getTime() - new Date(inChair.start).getTime()) / 60000} ticketId={inChair.ticketId} cents={svcCents(inChair)}>
          {canStart(inChair) && <StartButton me={me} a={inChair} testId="in-chair-start" onError={say} />}
        </InChair>}

        {next ? (
          <div className="card" style={{ padding: "12px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
            {/* Tap = details right here on Home (Oliver, Dec 15: don't jump to Calendar). */}
            <button type="button" onClick={() => setOpenId(next.id)} style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", width: "100%" }} data-testid="next-client" data-nopress>
              <span style={{ flex: 1 }}><b>{t("nextAt", { time: timeOf(next.start), name: next.client?.name?.trim() || t("walkIn") })}</b>
                <span className="cap" style={{ display: "block", color: next.status === "confirmed" ? undefined : "var(--orange-text)" }}>{svcNames(next)} · {next.status === "confirmed" ? t("confirmed") : t("notConfirmed")}</span></span>
              {next.arrivedAt ? <span className="tag jade" data-testid="next-checked-in">{t("checkedInAgo", { time: fmtMins(minsSince(next.arrivedAt, now), t("minUnit")) })}</span> : <NextIn start={next.start} now={now} />}
              <span className="cap">›</span>
            </button>
            {canStart(next) && <StartButton me={me} a={next} testId="next-start" onError={say} quiet={!!inChair && !inChair.ticketReady} />}
          </div>
        ) : <div className="cap">{t("noNext")}</div>}

        {inChair?.ticketReady && <SentToDesk name={inChair.client?.name?.trim() || t("walkIn")} cents={svcCents(inChair)} ticketId={inChair.ticketId} />}

        <Card pad>
          <div className="cap">{t("todaySoFar")}</div>
          <div className="money" data-testid="today-total">{todayEarn ? $(todayEarn.total_cents) : "—"}</div>
          {todayEarn && <div className="cap num">{t("todayLine", { services: $(todayEarn.services_cents), tips: $(tips), card: $(todayEarn.tips_card_cents), cash: $(todayEarn.tips_cash_cents), n: todayEarn.tickets })}</div>}
        </Card>

        {/* Calendar, Clients and Earnings are tabs below: no tiles repeating them (Dec 14, tech phone plan R6). */}
      </>}
      {openAppt && <Details a={openAppt} me={me} from="home" onClose={() => setOpenId(null)} />}
      {toast && <Toast onDone={() => setToast("")}>{toast}</Toast>}
    </TechShell>
  );
}

/** "in 12 min" / "now" next to my next client. */
function NextIn({ start, now }: { start: string; now: number }) {
  const t = useTranslations("tech");
  const m = minsUntil(start, now);
  return <span className="tag" data-testid="next-in" style={m <= 10 ? { background: "var(--orange-soft)", color: "var(--orange-text)" } : undefined}>{m <= 0 ? t("nowShort") : t("inMins", { time: fmtMins(m, t("minUnit")) })}</span>;
}

/** Finished, waiting for the desk to charge: secondary on the tech's Home (paying = the desk's job). One quiet row, no fill,
 *  no trace; tap = the read-only ticket. */
function SentToDesk({ name, cents, ticketId }: { name: string; cents: number; ticketId?: string | null }) {
  const t = useTranslations("tech");
  const body = <>
    <span style={{ flex: 1, minWidth: 0 }}><b>{name}</b>
      <span className="cap" style={{ display: "block" }} data-testid="in-chair-ready">{cents > 0 ? t("sentRow", { amount: $(cents) }) : t("sentToDesk")}</span></span>
    <span className="t-sent-tag">{t("readyTag")}</span>
    {ticketId && <span className="cap">›</span>}
  </>;
  return ticketId
    ? <SlideLink href={`/t/ticket/${ticketId}`} className="t-sent" data-testid="in-chair" data-state="ready">{body}</SlideLink>
    : <div className="t-sent" data-testid="in-chair" data-state="ready">{body}</div>;
}

/** Who is in my chair, in the desk's colours (motion = meaning, Dec 14): calm blue that fills with time used + the blue
 *  light trace while in the chair; over the usual time = orange trace; Finished = still amber. Two buttons, two jobs:
 *  small "+ Add service" and the one dark "Finish · $X" (opens the ticket straight on the finish question). */
function InChair({ name, what, start, planned, ticketId, ready, cents, children }: { name: string; what: string; start: string; planned: number; ticketId?: string | null; ready?: boolean; cents: number; children?: React.ReactNode }) {
  const t = useTranslations("tech");
  const now = useNow();
  const mins = minsSince(start, now);
  const usual = Math.max(1, Math.round(planned));
  const over = mins - usual;
  const pct = Math.min(100, Math.round((mins / usual) * 100));
  const state = ready ? "ready" : over > 0 ? "over" : "chair";
  return (
    <div className={`t-chair ${state}`} style={{ "--used": `${pct}%` } as React.CSSProperties} data-testid="in-chair" data-state={state}>
      <div className="t-chair-h">
        <b>{name}</b>
        <span className="t-chair-tag" data-testid="in-chair-tag">{ready ? t("readyTag") : over > 0 ? t("overTag", { time: fmtMins(over, t("minUnit")) }) : t("chairTag", { mins: fmtMins(mins, t("minUnit")) })}</span>
      </div>
      <span className="cap">{t("chairSub", { what, usual: fmtMins(usual, t("minUnit")) })}</span>
      {over > 0 && !ready && <span className="cap" data-testid="in-chair-over" style={{ color: "var(--orange-text)" }}>{t("overBy", { time: fmtMins(over, t("minUnit")) })}</span>}
      {/* Finished = ready for receipt: locked for the tech, so no buttons. */}
      {ticketId && (ready ? <span className="cap" data-testid="in-chair-ready">{cents > 0 ? t("chairWaiting", { amount: $(cents) }) : t("sentToDesk")}</span>
        : <div className="t-chair-acts">
            <SlideLink href={`/t/ticket/${ticketId}`} className="btn sm" data-testid="in-chair-add">{t("addOne")}</SlideLink>
            <SlideLink href={`/t/ticket/${ticketId}?finish=1`} className="btn primary" data-testid="in-chair-finish">{cents > 0 ? t("finishAmt", { amount: $(cents) }) : t("finish")}</SlideLink>
          </div>)}
      {children}
      {!ready && <span className={`trace-over${over > 0 ? " late" : ""}`} aria-hidden data-testid={over > 0 ? "trace-over" : "trace-chair"} />}
    </div>
  );
}
