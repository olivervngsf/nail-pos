"use client";
// Founder Admin · Home = alerts inbox (variation B): what needs us today, worst first; Handled hides it for the day (logged).
// Side: today's totals across salons + every salon with a health dot and a word (busy / normal / quiet), never its sales. Salons tab (variation A) = /admin/salons.
import Link from "next/link";
import { formatCents } from "@/lib/money";
import { fmtPhone } from "@/lib/onboarding/data";
import { PILOT_ENDS_SOON_DAYS, USE, alertsFor, healthOf, income, openAlerts, pilotDaysLeft, planOf, totals, usageOf, vsWeekAgo, type Alert, type Overview } from "@/lib/admin/health";
import { useEffect, useRef, useState } from "react";
import { Button, ListCard, ListRow } from "@/components/kit";
import StatusIcon from "@/components/StatusIcon";
import type { Tone } from "@/lib/admin/signals";
import { api } from "@/lib/api";
import { followText, textLine, type SendReply } from "@/lib/texting/client";
import { AdminTile, StatusWord } from "./AdminParts";
import { AdminShell, useAdmin } from "./shell";

const HEALTH_TONE: Record<string, Tone> = { bad: "bad", warn: "watch", good: "good", setup: "none" };

const $0 = (c: number) => formatCents(Math.round(c / 100) * 100).replace(/\.00$/, "");
const hello = (now: Date) => (now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening");
const ago = (iso: string | null, now: number) => {
  if (!iso) return "";
  const m = Math.round((now - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(m, 1)} min ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)} days ago`;
};
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export default function AdminHome() {
  const admin = useAdmin();
  return (
    <AdminShell tab="home" admin={admin} title="Founder Admin">
      {admin.data && <Inbox o={admin.data} onHandle={admin.handle} />}
    </AdminShell>
  );
}

function Inbox({ o, onHandle }: { o: Overview; onHandle: (salon: string, kind: string) => Promise<void> }) {
  const now = new Date(o.now);
  const alerts = openAlerts(o);
  const t = totals(o);
  const fine = o.salons.filter((s) => !alertsFor(s, o.now).length).length;
  const bad = alerts.filter((a) => a.level === "bad");
  const warn = alerts.filter((a) => a.level === "warn");
  const weekday = now.toLocaleDateString("en-US", { weekday: "short" });
  const trend = vsWeekAgo(t.ticketsToday, t.ticketsWeekAgo, weekday);
  const name = (id: string) => o.salons.find((s) => s.salon_id === id)?.salon_name ?? "Salon";
  const kindTitle = (id: string, kind: string) => {
    const s = o.salons.find((x) => x.salon_id === id);
    return (s && alertsFor(s, o.now).find((a) => a.kind === kind)?.title) ?? kind.replace(/_/g, " ");
  };

  return (
    <div className="ad-split">
      <section className="ad-wide-col" aria-label="Needs you">
        <div>
          <div className="eyebrow">{now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</div>
          <h1 className="h1" style={{ margin: "2px 0 4px" }}>{hello(now)}{o.me ? `, ${o.me.split(" ")[0]}` : ""}</h1>
          <p style={{ margin: 0, color: "var(--ink-soft)" }} data-testid="inbox-sum">
            {alerts.length ? `${alerts.length} thing${alerts.length === 1 ? "" : "s"} need you today.` : "Nothing needs you today."} {fine} salon{fine === 1 ? " is" : "s are"} fine.
          </p>
        </div>

        {bad.length > 0 && <><div className="eyebrow">Now</div>{bad.map((a) => <AlertCard key={a.salon_id + a.kind} a={a} big now={+now} onHandle={onHandle} />)}</>}
        {warn.length > 0 && <><div className="eyebrow">Today</div>{warn.map((a) => <AlertCard key={a.salon_id + a.kind} a={a} now={+now} onHandle={onHandle} />)}</>}
        {!alerts.length && <div className="card pad" style={{ textAlign: "center", padding: 32 }}><div className="h2">All good</div><p className="cap">Every salon is healthy right now.</p></div>}
        <TestText />

        {o.handled.length > 0 && <>
          <div className="eyebrow">Done today</div>
          <ListCard look="card" data-testid="done-today">
            {o.handled.map((h) => (
              <ListRow key={h.salon_id + h.kind} lead={<StatusIcon tone="good" size={16} />} title={`${name(h.salon_id)}: ${kindTitle(h.salon_id, h.kind)}`} meta={`${h.by} · ${time(h.at)}`} />
            ))}
          </ListCard>
        </>}
      </section>

      <aside className="ad-side" aria-label="All salons today">
        <OurMoney o={o} />
        <div className="card pad">
          <div className="eyebrow">Today, all salons</div>
          <div className="money" style={{ marginTop: 6 }} data-count="hero" data-testid="today-total">{$0(t.centsToday)}</div>
          <div className="cap">{t.ticketsToday} tickets{trend ? ` · ${trend}` : ""} · salons’ money, not ours</div>
          <div style={{ display: "flex", gap: 24, marginTop: 14 }}>
            <div><b className="num" style={{ fontSize: 18 }}>{t.salons}</b><div className="cap">salons</div></div>
            <div><b className="num" style={{ fontSize: 18 }}>{t.live}</b><div className="cap">live</div></div>
            <div><b className="num" style={{ fontSize: 18 }}>{t.settingUp}</b><div className="cap">setting up</div></div>
          </div>
        </div>
        <ListCard look="card" title={<span className="ad-lh"><span>Salons</span><Link className="btn sm" href="/admin/salons?add=1">+ Invite</Link></span>}>
          {o.salons.map((s) => {
            const h = healthOf(s, alertsFor(s, o.now));
            return (
              <ListRow key={s.salon_id} href={`/admin/salons/${s.salon_id}`} lead={<StatusIcon tone={HEALTH_TONE[h] ?? "none"} size={16} />}
                title={s.salon_name} trail={<span className="cap" data-testid="home-use">{USE[usageOf(s)]}</span>} />
            );
          })}
        </ListCard>
      </aside>
    </div>
  );
}

/** Our money (variation J): what salons pay us, pilots about to end, late payments. Each tile opens Salons on that view. */
function OurMoney({ o }: { o: Overview }) {
  const inc = income(o);
  const ending = o.salons.filter((s) => { const l = pilotDaysLeft(s, o.now); return l !== null && l <= PILOT_ENDS_SOON_DAYS; }).length;
  const late = o.salons.filter((s) => planOf(s) === "late").length;
  const tiles = [
    { k: "paid", n: `$${Math.round(inc.cents / 100)}`, label: "Paid us this month", sub: inc.paid ? `${inc.paid} paying salon${inc.paid === 1 ? "" : "s"}` : "No paying salons yet", href: "/admin/salons?view=paying", tone: "" as "" | "warn" | "bad" },
    { k: "pilots", n: String(ending), label: "Pilots ending soon", sub: `In ${PILOT_ENDS_SOON_DAYS} days or less · ${inc.pilot} in pilot`, href: "/admin/salons?view=pilot", tone: (ending ? "warn" : "") as "" | "warn" | "bad" },
    { k: "late", n: String(late), label: "Payment late", sub: late ? "Call them today" : "Everyone paid", href: "/admin/salons?view=paying", tone: (late ? "bad" : "") as "" | "warn" | "bad" },
  ];
  return (
    <section className="ad-money" aria-label="Our money" data-testid="our-money">
      {tiles.map((t) => <AdminTile key={t.k} label={t.label} value={t.n} sub={t.sub} href={t.href} tone={t.tone || undefined} testId={`money-${t.k}`} />)}
    </section>
  );
}

function AlertCard({ a, big, now, onHandle }: { a: Alert; big?: boolean; now: number; onHandle: (salon: string, kind: string) => Promise<void> }) {
  const phone = a.phone ? fmtPhone(a.phone.replace(/^\+1/, "")) : "";
  return (
    <article className={`card pad ad-alert${big ? " bad" : ""}`} data-testid="alert">
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <StatusWord tone={a.level === "bad" ? "bad" : "watch"}>{a.level === "bad" ? "Problem" : "Needs action"}</StatusWord>
        {a.since && <span className="cap">{ago(a.since, now)}</span>}
      </div>
      <h2 className={big ? "h2" : ""} style={{ margin: 0, fontSize: big ? undefined : 16, fontWeight: 600 }}>{a.salon}: {a.title}</h2>
      <p className="cap" style={{ margin: 0, fontSize: 14 }}>{a.why}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {phone && <a className={`btn${big ? " primary" : ""}`} href={`tel:${a.phone}`}>Call {a.owner?.split(" ")[0] ?? "owner"} · {phone}</a>}
        <Link className="btn" href={`/admin/salons/${a.salon_id}`}>Open salon</Link>
        <Button style={{ marginLeft: "auto" }} onClick={() => void onHandle(a.salon_id, a.kind)} data-testid="handled">Handled</Button>
      </div>
    </article>
  );
}

/** Send one real test text through the sender (trial Twilio: only to numbers verified in Twilio). */
function TestText() {
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const stopRef = useRef<() => void>(() => {});
  useEffect(() => () => stopRef.current(), []);
  const send = async () => {
    setBusy(true); setMsg(""); stopRef.current();
    try {
      // "Sent" only means Twilio took it; follow it until the carrier says delivered or not (and why).
      const r = await api<SendReply>("/api/sms/test", { to });
      setMsg(textLine(r));
      if (r.id && r.status === "sent") stopRef.current = followText(r.id, (s) => setMsg(textLine(s)));
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  return (
    <div className="card pad" style={{ gap: 10 }} data-testid="test-text">
      <b>Send a test text</b>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input className="inp" style={{ flex: "1 1 200px" }} inputMode="tel" placeholder="(510) 555-0100" aria-label="Mobile number" value={to} onChange={(e) => setTo(e.target.value)} />
        <Button variant="primary" disabled={busy || !to.trim()} onClick={() => void send()}>{busy ? "Sending…" : "Send test"}</Button>
      </div>
      {msg && <div className="cap" role="status">{msg}</div>}
    </div>
  );
}
