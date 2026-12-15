"use client";
// Owner Insights = Numbers v2 (Dec 1; board https://claude.ai/artifact/4A74YqKvHnaeR8HWsPqZy1, Oliver picked A + B + C + D).
// Owner only. Tabs: Overview (A's month + idea cards, B's KPIs, line chart, what moved sales, busy hours) · Services (C's money
// map + promote panel) · Clients · Team · Marketing · Report card (D). Every number opens a details drawer. Facts only — you decide.
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SOURCE_KIND_KEY, bySourceKind, sourceKind } from "@/lib/booking/sourceTag";
import { Chip, DateRangePicker, Drawer, LeftMenu, OfflineBanner, Segmented, SyncPill, TopBar, Button, Page } from "@/components/kit";
import StatusIcon from "@/components/StatusIcon";
import type { Desk } from "@/lib/desk";
import { useMe } from "@/lib/me";
import { formatCents } from "@/lib/money";
import { cameBack, fromYmd, kpis, rangeFor, rangeLabel, soFar, staffCsv, staffTable, stepView, trend, ymd, type Facts, type Period, type Range, type View } from "@/lib/numbers/kpis";
import { HOURS, addOns, clientMix, dailySales, drivers, grades, heat, ideas, serviceStats, sources, tooEarly, weeksLate, type Grade, type ServiceStat } from "@/lib/numbers/insights";
import { useNumbers } from "@/lib/numbers/load";

// No paid ticket yet in this period: show plain counts, never "▼ 100%" or a "best day" of $0.
const kpisEmpty = (f: Facts, r: Range) => kpis(f, r).tickets === 0;
const $0 = (c: number) => formatCents(Math.round(c / 100) * 100).replace(/\.00$/, "");
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
type Tab = "overview" | "services" | "clients" | "team" | "marketing" | "report";
const TABS: Tab[] = ["overview", "services", "clients", "team", "marketing", "report"];
type Drill = null | "sales" | "ticket" | "came" | "perhour" | "wait" | `tech:${string}`;
const TONE: Record<Grade, "good" | "watch" | "bad"> = { good: "good", watch: "watch", bad: "bad" };
const WD = (i: number) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: "short" }); // 2024-01-01 = Monday
const hr = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? " AM" : " PM"}`;
const ini = (n: string) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export default function Insights({ desk }: { desk: Desk }) {
  const t = useTranslations("insights");
  const tn = useTranslations("numbers");
  const who = useMe(); // owner only, same rule as the left menu + the database (numbers_facts = is_owner)
  const owner = desk.mode === "demo" || (who.me?.role === "owner" && (!who.isDevice || who.acting?.role === "owner"));
  const locale = useLocale();
  // Any day / week / month, back or forward, or any range (Oliver, Dec 2). Starts on this month.
  const [view, setView] = useState<View>(() => ({ per: "month", at: new Date() }));
  const [tab, setTab] = useState<Tab>("overview");
  const [drill, setDrill] = useState<Drill>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const { facts, now, savedAt, err } = useNumbers(desk.salonId, desk.mode === "live" && owner, view);
  const initials = desk.salonName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const r = rangeFor(view, now);
  const per: Period = r.shape;
  const cur = r.cur, cmp = soFar(r.cmp, r.cur, now);
  const isNow = r.current && view.per !== "custom";
  const label = isNow ? t(`per_${per}`) : rangeLabel(view, cur, locale);
  const vs = view.per === "custom" ? t("vs_custom", { n: r.days }) : isNow ? t(`vs_${per}`) : t(`vs_p${per}`);
  const anchor = view.per === "custom" ? view.to : view.at;
  // Quick picks in the date box: whole periods, so the picked one lights up.
  const td = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const pv = (v: View) => { const x = rangeFor(v, now).cur; return { from: ymd(x.from), to: ymd(new Date(x.to.getTime() - 86_400_000)) }; };
  const shift = (n: number) => new Date(td.getFullYear(), td.getMonth(), td.getDate() + n);
  const quick: { key: string; v: View }[] = [
    { key: "pToday", v: { per: "day", at: td } }, { key: "pYesterday", v: { per: "day", at: shift(-1) } },
    { key: "pThisWeek", v: { per: "week", at: td } }, { key: "pLastWeek", v: { per: "week", at: shift(-7) } },
    { key: "pThisMonth", v: { per: "month", at: td } }, { key: "pLastMonth", v: { per: "month", at: new Date(td.getFullYear(), td.getMonth() - 1, 1) } },
    { key: "p30", v: { per: "custom", from: shift(-29), to: td } }, { key: "p90", v: { per: "custom", from: shift(-89), to: td } },
    { key: "pYear", v: { per: "custom", from: new Date(td.getFullYear(), 0, 1), to: td } },
  ];
  const presets = quick.map((q) => ({ key: q.key, label: t(q.key), ...pv(q.v) }));
  const pickDates = (a: string, b: string, key?: string) => {
    const q = quick.find((x) => x.key === key) ?? quick.find((x) => { const y = pv(x.v); return y.from === a && y.to === b; });
    setView(q ? q.v : { per: "custom", from: fromYmd(a), to: fromYmd(b) });
  };
  const csv = () => {
    if (!facts) return;
    const blob = new Blob([staffCsv(staffTable(facts, cur), `${cur.from.toISOString().slice(0, 10)}..${new Date(cur.to.getTime() - 1).toISOString().slice(0, 10)}`)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `${desk.salonName.replace(/\W+/g, "-").toLowerCase()}-numbers-${per}.csv`; a.click();
  };
  return (
    <div className="app nm-app">
      <LeftMenu active="Numbers" salonInitials={initials} me={desk.me.display_name[0]} />
      <div className="col">
        <TopBar title={tn("title")} fact={owner ? label : undefined}
          action={owner ? <Button size="sm" variant="primary" onClick={csv} data-testid="nm-export">{tn("export")}</Button> : undefined}>
          {owner && <Segmented<Period | "custom"> label={t("period")} value={view.per} onChange={(v) => setView({ per: v === "custom" ? "month" : v, at: anchor })} options={(["day", "week", "month"] as Period[]).map((v) => ({ value: v, label: <span data-testid={`per-${v}`}>{t(`g_${v}`)}</span> }))} />}
          <SyncPill />
        </TopBar>
        <OfflineBanner />
        {!owner && !who.me ? <Page width="contained" className="oi" aria-busy="true" /> : !owner ? <Lock /> : <Page width="contained" as="div" className="oi-page">
          <div className="oi-tabs" role="tablist" aria-label={t("sections")}>
            {TABS.map((k) => <Chip key={k} role="tab" aria-selected={tab === k} on={tab === k} onClick={() => setTab(k)} data-testid={`tab-${k}`}>{t(`tab_${k}`)}</Chip>)}
          </div>
          <div className="oi-when" data-testid="oi-when">
            <button type="button" className="btn sm oi-step" aria-label={t("prev")} title={t("prev")} data-testid="oi-prev" onClick={() => setView(stepView(view, -1))}>‹</button>
            <DateRangePicker label={t("when")} from={ymd(cur.from)} to={ymd(new Date(cur.to.getTime() - 86_400_000))} presets={presets} onChange={pickDates} data-testid="oi-range" />
            <button type="button" className="btn sm oi-step" aria-label={t("next")} title={t("next")} data-testid="oi-next" onClick={() => setView(stepView(view, 1))}>›</button>
            {!r.current && <button type="button" className="btn sm ghost" data-testid="oi-now" onClick={() => setView({ per: per === "day" ? "day" : view.per === "custom" ? "month" : view.per, at: new Date() })}>{t("backNow")}</button>}
          </div>
          {desk.mode === "demo" && <div className="demo" style={{ margin: "12px 24px 0" }}>{tn("demo")}</div>}
          {!facts ? <main className="oi" aria-busy="true">{err && <p className="hint err">{err}</p>}</main> : (
            <main className="oi" data-testid={`oi-${tab}`}>
              {kpisEmpty(facts, cur) && <div className="oi-insight" style={{ background: "var(--fill)" }} data-testid="oi-nosales"><StatusIcon tone="none" /><span>{isNow ? t("noSalesYet", { p: label.toLowerCase() }) : t("noSalesIn", { p: label })}</span></div>}
              {!kpisEmpty(facts, cur) && tooEarly(facts, cmp) && <div className="oi-insight" style={{ background: "var(--fill)" }} data-testid="oi-early"><StatusIcon tone="none" /><span>{t("early")}</span></div>}
              {tab === "overview" && <Overview f={facts} cur={cur} cmp={cmp} cmpFull={r.cmp} per={per} pl={label} vs={vs} now={now} open={setDrill} go={setTab} pick={setPicked} />}
              {tab === "services" && <Services f={facts} cur={cur} cmp={cmp} picked={picked} pick={setPicked} />}
              {tab === "clients" && <Clients f={facts} cur={cur} now={now} />}
              {tab === "team" && <Team f={facts} cur={cur} open={setDrill} />}
              {tab === "marketing" && <Marketing f={facts} cur={cur} cmp={cmp} />}
              {tab === "report" && <Report f={facts} cur={cur} cmp={cmp} salonId={desk.salonId} go={setTab} />}
              <p className="cap">{tn("factsOnly", { time: savedAt ? new Date(savedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "—" })}</p>
            </main>)}
          {facts && drill && <DrillDrawer f={facts} cur={cur} cmp={cmp} per={per} drill={drill} close={() => setDrill(null)} />}
        </Page>}
      </div>
    </div>
  );
}

function Lock() {
  const t = useTranslations("insights");
  return (
    <Page width="contained" className="oi-lock" data-testid="oi-lock">
      <StatusIcon tone="bad" size={44} />
      <div className="h2">{t("lockTitle")}</div>
      <p className="cap" style={{ maxWidth: 360 }}>{t("lockText")}</p>
      <div style={{ display: "flex", gap: 8 }}><Link className="btn" href="/earnings">{t("myEarnings")}</Link><Link className="btn primary" href="/today">{t("backToday")}</Link></div>
    </Page>
  );
}

function Chg({ cur, prev, better = "up", money, unit }: { cur: number | null; prev: number | null; better?: "up" | "down"; money?: boolean; unit?: string }) {
  const tr = trend(cur, prev, better);
  if (tr.delta === null || tr.dir === "same") return <span className="oi-same">—</span>;
  const v = money ? $0(Math.abs(tr.delta)) : unit ? `${Math.abs(tr.delta)} ${unit}` : `${Math.abs(tr.pct ?? 0)}%`;
  return <span className={tr.good ? "oi-up" : "oi-down"}>{tr.dir === "up" ? "▲" : "▼"} {v}</span>;
}
function Ring({ pct, color = "var(--ink)", label, lg }: { pct: number; color?: string; label: ReactNode; lg?: boolean }) {
  return <span className={`oi-ring${lg ? " lg" : ""}`} style={{ background: `conic-gradient(${color} ${Math.max(0, Math.min(100, pct))}%, #ECECF2 0)` }}><b>{label}</b></span>;
}
function Bars({ rows }: { rows: { name: string; v: string; n: number; n2?: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n + (r.n2 ?? 0)));
  return <>{rows.map((r) => (
    <div className="oi-hb" key={r.name}><span>{r.name}</span><span className="oi-tr"><i style={{ width: `${(r.n / max) * 100}%` }} />{r.n2 !== undefined && <i className="tp" style={{ width: `${(r.n2 / max) * 100}%` }} />}</span><b>{r.v}</b></div>))}</>;
}
function Moved({ rows }: { rows: { name: string; delta: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.delta)));
  return <>{rows.map((r) => (
    <div className="oi-dv" key={r.name}><span>{r.name}</span>
      <span className="l"><i style={{ width: `${r.delta < 0 ? (-r.delta / max) * 100 : 0}%` }} /></span>
      <span className="r"><i style={{ width: `${r.delta > 0 ? (r.delta / max) * 100 : 0}%` }} /></span>
      <b className={r.delta < 0 ? "oi-down" : "oi-up"}>{r.delta < 0 ? "−" : "+"}{$0(Math.abs(r.delta))}</b></div>))}</>;
}
function Spark({ xs, color = "var(--ink)", h = 22, w = 72 }: { xs: number[]; color?: string; h?: number; w?: number | string }) {
  const max = Math.max(1, ...xs);
  const pts = xs.map((v, i) => `${((i / Math.max(1, xs.length - 1)) * 100).toFixed(1)},${(26 - (v / max) * 24).toFixed(1)}`).join(" ");
  return <svg width={w} height={h} viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}
function HeatMap({ f, cur }: { f: Facts; cur: Range }) {
  const t = useTranslations("insights");
  const h = heat(f, cur);
  return (<>
    <div className="oi-heat" role="img" aria-label={t("heatAria")}>
      {h.rows.map((r) => [<em key={`d${r.day}`}>{WD(r.day)}</em>, ...r.cells.map((c, i) => <span key={`${r.day}-${i}`} className={`${c.level ? `h${c.level}` : ""}${c.quiet ? " q" : ""}`} title={`${WD(r.day)} ${hr(HOURS[i])}: ${c.n}`} />)])}
    </div>
    <div className="oi-heat" style={{ marginTop: 4 }} aria-hidden="true"><span style={{ background: "none", height: "auto" }} />{HOURS.map((x) => <span key={x} style={{ background: "none", height: "auto", fontSize: 10 }}>{x % 2 ? hr(x).replace(/ (AM|PM)/, "") : ""}</span>)}</div>
    <div className="oi-key"><i style={{ background: "#ECECF2" }} />{t("quiet")}<i style={{ background: "#8E92BC" }} />{t("busy")}<i style={{ background: "#1E2257" }} />{t("full")}<i style={{ outline: "2px dashed var(--orange)", outlineOffset: -2, background: "#ECECF2" }} />{t("toFill")}</div>
  </>);
}

/* ---------- Overview ---------- */
function Overview({ f, cur, cmp, cmpFull, per, pl, vs, now, open, go, pick }: { f: Facts; cur: Range; cmp: Range; cmpFull: Range; per: Period; pl: string; vs: string; now: Date; open: (d: Drill) => void; go: (t: Tab) => void; pick: (s: string) => void }) {
  const t = useTranslations("insights");
  const a = kpis(f, cur), b = kpis(f, cmp);
  const days = useMemo(() => dailySales(f, cur, cmpFull, per === "day"), [f, cur, cmpFull, per]);
  const shown = days.filter((d) => d.from.getTime() <= now.getTime());
  const [hov, setHov] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => Math.max(d.cents, d.cmpCents)));
  const xy = (i: number, v: number) => [(i / Math.max(1, days.length - 1)) * 600, 146 - (v / max) * 130] as const;
  const lineA = shown.map((d, i) => xy(i, d.cents).join(",")).join(" ");
  const lineB = days.map((d, i) => xy(i, d.cmpCents).join(",")).join(" ");
  const area = shown.length ? `M0,150 L${shown.map((d, i) => xy(i, d.cents).join(",")).join(" L")} L${xy(shown.length - 1, 0)[0]},150 Z` : "";
  const best = shown.reduce((m, d, i) => (d.cents > (shown[m]?.cents ?? -1) ? i : m), 0);
  const empty = a.tickets === 0;
  const hi = hov ?? (shown.length && !empty ? best : null);
  const d = hi !== null ? days[hi] : null;
  const sd = trend(a.sales, b.sales);
  const seated = a.walkIns ? Math.round(((a.walkIns - a.walkOuts) / a.walkIns) * 100) : null;
  const back = cameBack(f.visits, cur.to).pct;
  const moved = drivers(serviceStats(f, cur, cmp));
  const idea = ideas(f, cur, cmp);
  const h = heat(f, cur);
  const ad = addOns(f, cur);
  const label = (x: typeof days[number]) => per === "day" ? hr(x.from.getHours()) : x.from.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  return (<>
    <section className="oi-card oi-hero">
      <div className="oi-hero-l">
        <span className="cap">{t("salesP", { p: pl })}</span>
        <span className="oi-big" data-testid="kpi-sales">{$0(a.sales)}</span>
        {!empty && sd.pct !== null && <span className={`oi-chip ${sd.dir === "same" ? "same" : sd.good ? "up" : "down"}`}>{sd.dir === "up" ? "▲" : sd.dir === "down" ? "▼" : ""} {Math.abs(sd.pct)}% {vs}</span>}
        {empty && <span className="cap">{t("lastTime", { v: $0(b.sales) })}</span>}
        {!empty && <Button size="sm" onClick={() => open("sales")} data-testid="oi-why">{t("whyMoved")} ›</Button>}
      </div>
      <div className="oi-chart" onMouseLeave={() => setHov(null)}>
        <svg viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label={t("chartAria")}>
          {area && <path d={area} fill="#E6E8F4" />}
          <polyline points={lineB} fill="none" stroke="#A0A0AA" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          <polyline points={lineA} fill="none" stroke="#16161A" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="oi-hov">{days.map((x, i) => <button key={i} type="button" aria-label={`${label(x)} ${$0(x.cents)}`} onMouseEnter={() => setHov(i)} onFocus={() => setHov(i)} onClick={() => setHov(i)} data-testid={`day-${i}`} />)}</div>
        {d && hi !== null && (() => {
          const [x, y] = xy(hi, d.cents); const left = `${(x / 600) * 100}%`;
          const diff = d.cmpCents ? Math.round(((d.cents - d.cmpCents) / d.cmpCents) * 100) : null;
          return <>
            <span className="oi-guide" style={{ left }} />
            <span className="oi-dot" style={{ left, top: `${(y / 150) * 100}%` }} />
            <div className="oi-tip" data-testid="oi-tip" style={{ left, transform: hi > days.length * 0.66 ? "translateX(calc(-100% - 14px))" : "translateX(14px)" }}>
              <span>{label(d)}{hov === null ? ` · ${t("bestDay")}` : ""}</span><b>{$0(d.cents)}</b>
              {diff !== null && <span>{diff >= 0 ? "▲" : "▼"} {Math.abs(diff)}% {vs} ({$0(d.cmpCents)})</span>}
              <span>{t("tickets", { n: d.tickets })}</span>
            </div></>;
        })()}
      </div>
    </section>

    <div className="oi-g oi-g4 oi-kpis">
      <button type="button" className="oi-kpi" onClick={() => open("ticket")} data-testid="kpi-ticket"><span className="oi-ico blue">$</span><span className="col"><span className="cap">{t("k_ticket")}</span><span className="v">{empty ? "—" : $0(a.avgTicket)}</span>{empty ? <span className="oi-same">{t("noTickets")}</span> : <Chg cur={a.avgTicket} prev={b.avgTicket} money />}</span><span className="oi-more">›</span></button>
      <button type="button" className="oi-kpi" onClick={() => open("came")} data-testid="kpi-came"><Ring pct={back ?? 0} color="#5B3FC4" label={back === null ? "—" : `${back}%`} /><span className="col"><span className="cap">{t("k_came")}</span><span className="v">{back === null ? "—" : `${back}%`}</span><span className="oi-same">{t("lostN", { n: f.lost.length })}</span></span><span className="oi-more">›</span></button>
      <button type="button" className="oi-kpi" onClick={() => open("perhour")} data-testid="kpi-perhour"><span className="oi-ico jade">⏱</span><span className="col"><span className="cap">{t("k_perhour")}</span><span className="v">{a.perHour === null ? "—" : $0(a.perHour)}</span><Chg cur={a.perHour} prev={b.perHour} money /></span><span className="oi-more">›</span></button>
      <button type="button" className="oi-kpi" onClick={() => open("wait")} data-testid="kpi-wait"><Ring pct={seated ?? 0} color="#2F9E44" label={seated === null ? "—" : `${seated}%`} /><span className="col"><span className="cap">{t("k_seated")}</span><span className="v">{a.waitAvg === null ? "—" : t("min", { n: a.waitAvg })}</span><span className={a.walkOuts ? "oi-down" : "oi-same"}>{t("walkedOut", { n: a.walkOuts })}</span></span><span className="oi-more">›</span></button>
    </div>

    {idea.length > 0 && <>
      <span className="h2">{t("ideas")}</span>
      <div className="oi-g oi-g4" data-testid="oi-ideas">
        {idea.map((x) => {
          if (x.kind === "promote") { const s = serviceStats(f, cur, cmp).find((y) => y.name === x.service); return (
            <article className="oi-idea" key="p"><div className="top"><span className="oi-ico blue">↗</span><span className="oi-chip up">▲ {x.pct}%</span></div>
              <div className="t">{t("i_promote", { s: x.service })}</div><div className="pic">{s && <Spark xs={s.weeks} color="#1D4ED8" h={52} w="100%" />}</div>
              <Button size="sm" variant="primary" onClick={() => { pick(x.service); go("services"); }}>{t("promoteIt")}</Button></article>); }
          if (x.kind === "quiet") return (
            <article className="oi-idea" key="q"><div className="top"><span className="oi-ico orng">◷</span><span className="oi-chip down">{t("pctFull", { n: x.pct })}</span></div>
              <div className="t">{t("i_quiet", { d: WD(x.day), from: hr(x.from), to: hr(x.to) })}</div>
              <div className="pic"><div className="oi-strip">{h.rows[x.day].cells.map((c, i) => <span key={i} style={{ background: ["#ECECF2", "#C9CBE0", "#8E92BC", "#4A4F86", "#1E2257"][c.level] }} />)}</div></div>
              <Button size="sm" variant="primary" onClick={() => go("services")}>{t("planDeal")}</Button></article>);
          if (x.kind === "bringBack") return (
            <article className="oi-idea" key="b"><div className="top"><span className="oi-ico vio">↺</span><span className="n">{x.n}</span></div>
              <div className="t">{t("i_back")}</div>
              <div className="pic"><div className="oi-faces">{f.lost.slice(0, 5).map((c, i) => <span key={i} style={{ background: ["#F3D9C4", "#D6E4F5", "#E3DDF5", "#D9EDDC", "#F5E3C9"][i] }}>{ini(c.name)}</span>)}{f.lost.length > 5 && <span>+{f.lost.length - 5}</span>}</div></div>
              <Button size="sm" variant="primary" onClick={() => go("clients")}>{t("seeWho", { n: x.texts })}</Button></article>);
          return (
            <article className="oi-idea" key="a"><div className="top"><span className="oi-ico jade">+</span><span className="n">{x.team}%</span></div>
              <div className="t">{t("i_addon")}</div>
              <div className="pic"><div className="oi-cmp"><div><span>{x.best}</span><i style={{ width: "100%" }} /><b>{x.bestPct}%</b></div><div><span>{t("team")}</span><i className="lt" style={{ width: `${(x.team / Math.max(1, x.bestPct)) * 100}%` }} /><b>{x.team}%</b></div></div></div>
              <Button size="sm" variant="primary" onClick={() => go("team")}>{t("showTeam")}</Button></article>);
        })}
      </div></>}

    {moved.length > 0 && !empty && (
      <button type="button" className="oi-card oi-tap" onClick={() => open("sales")} data-testid="oi-moved">
        <div className="oi-hd"><span className="h2">{t("moved")}</span><span className="cap">{vs} · {sd.delta !== null ? `${sd.delta >= 0 ? "+" : "−"}${$0(Math.abs(sd.delta))}` : ""}</span><span className="oi-more">{t("details")} ›</span></div>
        <Moved rows={moved} />
      </button>)}

    <section className="oi-card">
      <div className="oi-hd"><span className="h2">{t("busyHours")}</span>{ad.team !== null && <span className="cap">{h.quiet ? t("quietWin", { d: WD(h.quiet.day), from: hr(h.quiet.from), to: hr(h.quiet.to) }) : ""}</span>}</div>
      <HeatMap f={f} cur={cur} />
    </section>
  </>);
}

/* ---------- Services ---------- */
const TM_COLS = ["#1E2257", "#2B3170", "#3D4488", "#4F57A0", "#6D73B0", "#7F85BC", "#9A9EC9", "#E4E5F0"];
const TM_AREA = ["1/1/3/5", "1/5/3/8", "1/8/2/12", "2/8/3/12", "1/12/2/17", "2/12/3/15", "2/15/3/17", "1/17/3/21"];
function Services({ f, cur, cmp, picked, pick }: { f: Facts; cur: Range; cmp: Range; picked: string | null; pick: (s: string) => void }) {
  const t = useTranslations("insights");
  const all = serviceStats(f, cur, cmp).filter((s) => s.sold > 0);
  const total = sum(all.map((s) => s.cents));
  if (!all.length) return <div className="oi-card cap">{t("noSales")}</div>;
  const top = all.slice(0, 7);
  const rest = all.slice(7);
  const blocks: (ServiceStat & { other?: number })[] = rest.length ? [...top, { ...rest[0], name: t("otherN", { n: rest.length }), cents: sum(rest.map((s) => s.cents)), share: Math.round((sum(rest.map((s) => s.cents)) / (total || 1)) * 100), tag: "steady", pct: null, other: rest.length }] : top;
  const grid = blocks.length === 8;
  const sel = all.find((s) => s.name === picked) ?? all.find((s) => s.tag === "rising") ?? all[0];
  const maxC = Math.max(1, ...all.map((s) => s.cents));
  const tagWord = (s: ServiceStat) => t(`tag_${s.tag}`);
  const trWord = (s: ServiceStat) => (s.pct === null ? t("tag_new") : `${s.pct >= 0 ? "▲" : "▼"} ${Math.abs(s.pct)}%`);
  const avg = sel.sold ? Math.round(sel.cents / sel.sold) : 0;
  const caption = t("caption", { s: sel.name, p: $0(avg) });
  return (<>
    <section className="oi-card">
      <div className="oi-hd"><span className="h2">{t("whereSales")}</span><span className="cap">{t("inServices", { v: $0(total) })}</span></div>
      <div className={`oi-tm${grid ? "" : " flex"}`} data-testid="oi-treemap">
        {blocks.map((s, i) => (
          <button key={s.name} type="button" className={s.name === sel.name ? "on" : ""} onClick={() => !s.other && pick(s.name)} aria-label={`${s.name} ${$0(s.cents)}`}
            style={{ ...(grid ? { gridArea: TM_AREA[i] } : { flex: `${Math.max(1, s.share)} 1 0` }), background: s.tag === "rising" ? "#1D4ED8" : TM_COLS[i] ?? TM_COLS[7], color: (TM_COLS[i] ?? TM_COLS[7]) === TM_COLS[7] && s.tag !== "rising" ? "var(--ink)" : "#fff" }}>
            <span className="oi-nm">{s.name}</span>
            <span><span className="v" style={{ display: "block" }}>{$0(s.cents)}</span><span className="sh">{s.share}% · {s.other ? "" : trWord(s)}</span></span>
          </button>))}
      </div>
    </section>
    <div className="oi-g oi-g2">
      <section className="oi-card">
        <div className="oi-hd"><span className="h2">{t("ranked")}</span><span className="cap">{t("rankedSub")}</span></div>
        {all.map((s) => (
          <button key={s.name} type="button" className={`oi-rk${s.name === sel.name ? " on" : ""}`} onClick={() => pick(s.name)} data-testid="oi-svc">
            <span className="oi-nm">{s.name}</span><Spark xs={s.weeks} color={s.tag === "falling" ? "#B4380A" : "#1D4ED8"} />
            <span className={`tg ${s.tag === "falling" ? "oi-down" : s.tag === "rising" ? "oi-up" : "oi-same"}`}>{trWord(s)}</span>
            <span className="bar"><i style={{ width: `${(s.cents / maxC) * 100}%` }} /></span><span className="cap" style={{ textAlign: "right" }}>{$0(s.cents)}</span><span className="cap" style={{ textAlign: "right" }}>{t("soldN", { n: s.sold })}</span>
          </button>))}
      </section>
      <section className="oi-card" aria-label={t("promote")} data-testid="oi-promote">
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Ring lg pct={sel.share} color="#1D4ED8" label={`${sel.share}%`} />
          <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}><span className="eyebrow">{t("promote")}</span><span className="h1">{sel.name}</span>
            <span><span className={`oi-chip ${sel.tag === "falling" ? "down" : sel.pct === null ? "same" : "up"}`}>{tagWord(sel)} {sel.pct !== null ? trWord(sel) : ""}</span></span></div>
        </div>
        <div className="oi-facts"><span>{t("avgPrice", { p: $0(avg) })}</span><span>{t("soldN", { n: sel.sold })}</span>{sel.techs.length > 0 && <span>★ {sel.techs.map((x) => x.name).join(" · ")}</span>}</div>
        <div className="oi-moves">
          <Link className="oi-mv" href="/settings/booking-page"><span className="oi-ico blue">★</span><b>{t("mv_feature")}</b><span>{t("free")}</span></Link>
          <Link className="oi-mv" href="/settings/texting"><span className="oi-ico vio">✉</span><b>{t("mv_text")}</b><span>{t("mv_textSub")}</span></Link>
          <button type="button" className="oi-mv" onClick={() => { void navigator.clipboard?.writeText(caption); }} title={caption}><span className="oi-ico orng">◎</span><b>{t("mv_post")}</b><span>{t("mv_postSub")}</span></button>
          <span className="oi-mv" aria-disabled="true"><span className="oi-ico jade">%</span><b>{t("mv_deal")}</b><span>{t("soon")}</span></span>
        </div>
      </section>
    </div>
  </>);
}

/* ---------- Clients ---------- */
function Clients({ f, cur, now }: { f: Facts; cur: Range; now: Date }) {
  const t = useTranslations("insights");
  const m = clientMix(f, cur);
  const tc = useTranslations("calendar");
  const src = sources(f, cur);
  const tot = Math.max(1, m.new + m.back + m.noName);
  const a = (m.new / tot) * 100, b = a + (m.back / tot) * 100;
  const texts = f.lost.filter((x) => x.textsOk).length;
  return (<>
    <div className="oi-g oi-g2">
      <section className="oi-card" style={{ display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
        <span className="oi-ring lg" style={{ background: `conic-gradient(#6B6F9E 0 ${a}%, #16161A ${a}% ${b}%, #D9DBEA ${b}% 100%)` }}><b>{m.visits}</b></span>
        <div style={{ flex: 1, minWidth: 180 }}>
          <Bars rows={[{ name: t("mixNew"), v: String(m.new), n: m.new }, { name: t("mixBack"), v: String(m.back), n: m.back }, { name: t("mixReg"), v: String(m.regulars), n: m.regulars }, { name: t("mixNoName"), v: String(m.noName), n: m.noName }]} />
        </div>
      </section>
      <section className="oi-card">
        <div className="oi-hd"><span className="h2">{t("newFrom")}</span></div>
        {src.length ? <Bars rows={bySourceKind(src).map((r) => ({ name: tc(SOURCE_KIND_KEY[r.kind]), v: String(r.n), n: r.n }))} /> : <p className="cap">{t("noNew")}</p>}
      </section>
    </div>
    <section className="oi-card" data-testid="oi-lost">
      <div className="oi-hd"><span className="h2">{t("slipping", { n: f.lost.length })}</span><span className="cap">{t("weeksLate")}</span>
        {texts > 0 && <Link className="btn primary sm" href="/clients">{t("textN", { n: texts })}</Link>}</div>
      {f.lost.length === 0 ? <p className="cap">{t("noneSlipping")}</p> : f.lost.slice(0, 12).map((c, i) => {
        const wk = weeksLate(c.lastVisit, c.gapDays, now);
        return (
          <div className="oi-lost" key={c.id ?? `${c.name}-${i}`}>
            <span className="av" style={{ width: 36, height: 36 }}>{ini(c.name)}</span>
            <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}><b style={{ fontSize: 14 }}>{c.name}{c.last4 ? ` ••${c.last4}` : ""}</b>
              <span className="oi-late"><i style={{ width: `${Math.min(100, ((wk ?? 0) / 8) * 100)}%` }} /></span></span>
            <b style={{ textAlign: "right" }}>{wk === null ? "—" : t("wk", { n: wk })}</b>
          </div>);
      })}
    </section>
  </>);
}

/* ---------- Team ---------- */
function Team({ f, cur, open }: { f: Facts; cur: Range; open: (d: Drill) => void }) {
  const t = useTranslations("insights");
  const rows = staffTable(f, cur);
  const ad = addOns(f, cur);
  if (!rows.length) return <div className="oi-card cap">{t("noTeam")}</div>;
  const byHour = [...rows].filter((r) => r.perHour !== null).sort((a, b) => b.perHour! - a.perHour!)[0];
  const byReb = [...rows].filter((r) => r.rebookedPct !== null).sort((a, b) => b.rebookedPct! - a.rebookedPct!)[0];
  const byAdd = ad.per[0];
  const maxS = Math.max(1, ...rows.map((r) => r.sales + r.tips));
  return (<>
    <div className="oi-g oi-g3">
      <div className="oi-grade"><Ring pct={byHour ? 80 : 0} color="#1D4ED8" label={byHour ? $0(byHour.perHour!) : "—"} /><b>{byHour?.name ?? "—"}</b><span className="cap">{t("mostPerHour")}</span></div>
      <div className="oi-grade"><Ring pct={byAdd?.pct ?? 0} color="#2F9E44" label={byAdd?.pct !== null && byAdd ? `${byAdd.pct}%` : "—"} /><b>{byAdd?.name ?? "—"}</b><span className="cap">{t("mostAddOns")}</span></div>
      <div className="oi-grade"><Ring pct={byReb?.rebookedPct ?? 0} color="#5B3FC4" label={byReb ? `${byReb.rebookedPct}%` : "—"} /><b>{byReb?.name ?? "—"}</b><span className="cap">{t("mostRebooked")}</span></div>
    </div>
    <section className="oi-card">
      <div className="oi-hd"><span className="h2">{t("salesTips")}</span><span className="cap">■ {t("sales")} <span style={{ color: "#8E92BC" }}>■</span> {t("tipsAll")}</span></div>
      {rows.map((r) => (
        <button key={r.id} type="button" className="oi-tap" style={{ background: "none", borderRadius: 10 }} onClick={() => open(`tech:${r.id}`)} data-testid="oi-tech">
          <div className="oi-hb" style={{ gridTemplateColumns: "110px minmax(0,1fr) 96px" }}><span><b>{r.name}</b></span>
            <span className="oi-tr" style={{ height: 20, borderRadius: 6 }}><i style={{ width: `${(r.sales / maxS) * 100}%` }} /><i className="tp" style={{ width: `${(r.tips / maxS) * 100}%` }} /></span><b>{$0(r.sales)} ›</b></div>
        </button>))}
    </section>
    <section className="oi-card" style={{ overflowX: "auto" }}>
      <table className="dtable" data-testid="nm-staff">
        <thead><tr><th>{t("name")}</th><th>{t("sales")}</th><th>{t("hours")}</th><th>{t("perHour")}</th><th>{t("addOnRate")}</th><th>{t("rebooked")}</th><th>{t("tipsAll")}</th></tr></thead>
        <tbody>{rows.map((r) => { const x = ad.per.find((y) => y.id === r.id); return (
          <tr key={r.id}><td><b>{r.name}</b></td><td>{$0(r.sales)}</td><td>{r.hours}</td><td>{r.perHour === null ? "—" : $0(r.perHour)}</td><td>{x?.pct == null ? "—" : `${x.pct}%`}</td><td>{r.rebookedPct === null ? "—" : `${r.rebookedPct}%`}</td><td>{$0(r.tips)}</td></tr>); })}</tbody>
      </table>
    </section>
  </>);
}

/* ---------- Marketing ---------- */
function Marketing({ f, cur, cmp }: { f: Facts; cur: Range; cmp: Range }) {
  const t = useTranslations("insights");
  const tc = useTranslations("calendar");
  const src = sources(f, cur), prev = sources(f, cmp);
  const newA = sum(src.map((s) => s.n)), newB = sum(prev.map((s) => s.n));
  const online = sum(src.filter((s) => sourceKind(s.source) === "online").map((s) => s.n));
  return (<>
    <div className="oi-g oi-g2e">
      <section className="oi-card" style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
        <Ring lg pct={newA ? (online / newA) * 100 : 0} color="#1D4ED8" label={newA ? `${Math.round((online / newA) * 100)}%` : "—"} />
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}><span className="cap">{t("newClients")}</span><span className="oi-big" style={{ fontSize: 36, lineHeight: "40px" }}>{newA}</span><Chg cur={newA} prev={newB} /><span className="cap">{t("foundOnline")}</span></div>
      </section>
      <section className="oi-card">
        <div className="oi-hd"><span className="h2">{t("newFrom")}</span></div>
        {src.length ? <Bars rows={bySourceKind(src).map((r) => ({ name: tc(SOURCE_KIND_KEY[r.kind]), v: String(r.n), n: r.n }))} /> : <p className="cap">{t("noNew")}</p>}
      </section>
    </div>
    <div className="oi-soon" data-testid="oi-soon"><b style={{ color: "var(--ink)" }}>{t("soonTitle")}</b><br />{t("soonText")}</div>
  </>);
}

/* ---------- Report card ---------- */
function Report({ f, cur, cmp, salonId, go }: { f: Facts; cur: Range; cmp: Range; salonId: string; go: (t: Tab) => void }) {
  const t = useTranslations("insights");
  const g = grades(f, cur, cmp);
  const a = kpis(f, cur), b = kpis(f, cmp);
  const sd = trend(a.sales, b.sales);
  const moves = ideas(f, cur, cmp).slice(0, 3);
  const key = `nailpos.moves.${salonId}.${cur.from.toISOString().slice(0, 10)}`;
  const [done, setDone] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch { return {}; } });
  const tick = (k: string) => { const n = { ...done, [k]: !done[k] }; setDone(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* */ } };
  const tab: Record<keyof typeof g, Tab> = { money: "overview", clients: "clients", services: "services", busy: "overview", team: "team", marketing: "marketing" };
  return (<>
    <section className="oi-card oi-hero">
      <div className="oi-hero-l"><span className="cap">{t("reportFor")}</span><span className="oi-big">{$0(a.sales)}</span>
        {a.tickets > 0 && sd.pct !== null && <span className={`oi-chip ${sd.good ? "up" : sd.dir === "same" ? "same" : "down"}`}>{sd.dir === "up" ? "▲" : sd.dir === "down" ? "▼" : ""} {Math.abs(sd.pct)}%</span>}</div>
      <div className="oi-g oi-g3" style={{ gap: 10 }} data-testid="oi-grades">
        {(Object.keys(g) as (keyof typeof g)[]).map((k) => (
          <button key={k} type="button" className="oi-grade oi-tap" onClick={() => go(tab[k])}><StatusIcon tone={TONE[g[k]]} size={36} /><b>{t(`g_${k}`)}</b><span className="cap">{t(`gw_${g[k]}`)}</span></button>))}
      </div>
    </section>
    <section className="oi-card">
      <div className="oi-hd"><span className="h2">{t("moves")}</span></div>
      {moves.length === 0 ? <p className="cap">{t("noMoves")}</p> : moves.map((m) => {
        const k = m.kind;
        const text = m.kind === "promote" ? t("mv1_promote", { s: m.service }) : m.kind === "quiet" ? t("mv1_quiet", { d: WD(m.day), from: hr(m.from), to: hr(m.to) }) : m.kind === "bringBack" ? t("mv1_back", { n: m.texts }) : t("mv1_addon", { s: m.best });
        return <label className="oi-ck" key={k}><input type="checkbox" checked={!!done[k]} onChange={() => tick(k)} />{text}</label>;
      })}
    </section>
    <div className="oi-soon"><b style={{ color: "var(--ink)" }}>{t("mondayTitle")}</b><br />{t("mondayText")}</div>
  </>);
}

/* ---------- details drawer ---------- */
function DrillDrawer({ f, cur, cmp, per, drill, close }: { f: Facts; cur: Range; cmp: Range; per: Period; drill: Exclude<Drill, null>; close: () => void }) {
  const t = useTranslations("insights");
  const a = kpis(f, cur), b = kpis(f, cmp);
  const rows = staffTable(f, cur);
  const ad = addOns(f, cur);
  const s = serviceStats(f, cur, cmp);
  const sec = (title: string, body: ReactNode) => <div className="oi-dsec"><span className="eyebrow">{title}</span>{body}</div>;
  let title = "", big = "", chg: ReactNode = null, insight = "", body: ReactNode = null;
  if (drill === "sales") {
    const moved = drivers(s);
    const up = moved.filter((x) => x.delta > 0).slice(0, 2).map((x) => x.name), down = moved.filter((x) => x.delta < 0).map((x) => x.name);
    title = t("d_sales"); big = $0(a.sales); chg = <Chg cur={a.sales} prev={b.sales} />;
    insight = up.length ? t("ins_sales", { up: up.join(" + "), down: down.length ? down.slice(-2).join(", ") : "—" }) : t("ins_none");
    const days = dailySales(f, cur, cmp, per === "day");
    const chunks: { name: string; n: number }[] = [];
    const size = per === "month" ? 7 : 1;
    days.forEach((d, i) => { const k = Math.floor(i / size); if (!chunks[k]) chunks[k] = { name: per === "month" ? `${d.from.toLocaleDateString(undefined, { month: "short", day: "numeric" })}+` : per === "day" ? hr(d.from.getHours()) : WD((d.from.getDay() + 6) % 7), n: 0 }; chunks[k].n += d.cents; });
    while (chunks.length > 1 && chunks[chunks.length - 1].n === 0) chunks.pop(); // weeks still to come
    body = <>{sec(t("movedVs"), <Moved rows={moved} />)}{sec(per === "month" ? t("byWeek") : per === "day" ? t("byHour") : t("byDay"), <Bars rows={chunks.map((c) => ({ name: c.name, v: $0(c.n), n: c.n }))} />)}{sec(t("byService"), <Bars rows={s.filter((x) => x.sold).slice(0, 6).map((x) => ({ name: x.name, v: $0(x.cents), n: x.cents }))} />)}</>;
  } else if (drill === "ticket") {
    title = t("k_ticket"); big = $0(a.avgTicket); chg = <Chg cur={a.avgTicket} prev={b.avgTicket} money />;
    insight = ad.avgWith && ad.avgWithout ? t("ins_ticket", { w: $0(ad.avgWith), wo: $0(ad.avgWithout) }) : t("ins_none");
    body = <>{ad.avgWith !== null && ad.avgWithout !== null && sec(t("withWithout"), <Bars rows={[{ name: t("withAdd"), v: $0(ad.avgWith), n: ad.avgWith }, { name: t("noAdd"), v: $0(ad.avgWithout), n: ad.avgWithout }]} />)}
      {sec(t("byTech"), <Bars rows={rows.map((r) => ({ name: r.name, v: $0(r.avgTicket), n: r.avgTicket }))} />)}</>;
  } else if (drill === "came") {
    const back = cameBack(f.visits, cur.to);
    title = t("k_came"); big = back.pct === null ? "—" : `${back.pct}%`; chg = <span className="oi-same">{t("ofN", { back: back.back, of: back.of })}</span>;
    insight = t("ins_came", { n: f.lost.length });
    body = <>{sec(t("rebookedByTech"), <Bars rows={rows.filter((r) => r.rebookedPct !== null).map((r) => ({ name: r.name, v: `${r.rebookedPct}%`, n: r.rebookedPct! }))} />)}</>;
  } else if (drill === "perhour") {
    title = t("k_perhour"); big = a.perHour === null ? "—" : $0(a.perHour); chg = <Chg cur={a.perHour} prev={b.perHour} money />;
    insight = t("ins_perhour", { h: Math.round(a.hours) });
    body = sec(t("byTech"), <Bars rows={rows.filter((r) => r.perHour !== null).map((r) => ({ name: r.name, v: $0(r.perHour!), n: r.perHour! }))} />);
  } else if (drill === "wait") {
    const w = f.walkins.filter((x) => { const tt = new Date(x.came).getTime(); return tt >= cur.from.getTime() && tt < cur.to.getTime(); });
    const outBy = new Map<number, number>(); w.filter((x) => x.walkedOut).forEach((x) => { const h = new Date(x.came).getHours(); outBy.set(h, (outBy.get(h) ?? 0) + 1); });
    title = t("k_seated"); big = a.waitAvg === null ? "—" : t("min", { n: a.waitAvg }); chg = <span className={a.walkOuts ? "oi-down" : "oi-same"}>{t("walkedOut", { n: a.walkOuts })}</span>;
    insight = a.walkOuts ? t("ins_wait", { n: a.walkOuts }) : t("ins_waitNone");
    body = sec(t("outByHour"), outBy.size ? <Bars rows={[...outBy.entries()].sort((x, y) => x[0] - y[0]).map(([h, n]) => ({ name: hr(h), v: String(n), n }))} /> : <p className="cap">{t("noneOut")}</p>);
  } else {
    const id = drill.slice(5);
    const r = rows.find((x) => x.id === id);
    const mine = new Map<string, number>();
    f.tickets.filter((x) => { const tt = new Date(x.paidAt).getTime(); return tt >= cur.from.getTime() && tt < cur.to.getTime(); })
      .forEach((x) => x.lines.filter((l) => l.kind === "service" && l.staff === id).forEach((l) => mine.set(l.name || "Service", (mine.get(l.name || "Service") ?? 0) + 1)));
    const teamPh = (() => { const h = sum(rows.map((x) => x.hours)); return h ? Math.round(sum(rows.map((x) => x.sales)) / h) : 0; })();
    const x = ad.per.find((y) => y.id === id);
    title = r?.name ?? ""; big = r ? $0(r.sales) : "—"; chg = <span className="oi-same">{t("tipsV", { v: $0(r?.tips ?? 0) })}</span>;
    insight = t("ins_tech", { add: x?.pct ?? 0, team: ad.team ?? 0, reb: r?.rebookedPct ?? 0 });
    body = <>{sec(t("topServices"), <Bars rows={[...mine.entries()].sort((p, q) => q[1] - p[1]).slice(0, 5).map(([name, n]) => ({ name, v: String(n), n }))} />)}
      {r?.perHour != null && sec(t("perHourVsTeam"), <Bars rows={[{ name: r.name, v: $0(r.perHour), n: r.perHour }, { name: t("team"), v: $0(teamPh), n: teamPh }]} />)}</>;
  }
  return (
    <div className="oi-drawer">
      <Drawer title={title} onClose={close} footer={<Button onClick={close}>{t("close")}</Button>}>
        <div data-testid="oi-drawer" style={{ display: "contents" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}><span className="oi-big" style={{ fontSize: 40, lineHeight: "44px" }}>{big}</span>{chg}</div>
          <div className="oi-insight"><StatusIcon tone="good" /><span>{insight}</span></div>
          {body}
        </div>
      </Drawer>
    </div>
  );
}
