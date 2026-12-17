"use client";
// Founder Admin → Speed (Oliver, Dec 17). Two dashboards that never mix their numbers:
//  Live       = "are real salons slow right now?" Real taps from every signed-in screen (speed_report), any dates.
//  Load tests = "how much can we carry, did the fix help?" The same fake test every run; capacity = busy salons at once.
// The link between them: busiest hour on live vs the latest test's capacity ("capacity used").
// Data: admin_speed(from, to) (migration 20270308000001_speed_dashboard), refreshed every minute while showing.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rpc } from "@/lib/auth";
import { secs, statusOf, type Status } from "@/lib/speed";
import { CAPACITY_GOAL, TAP_GOAL_MS, capacityUsed, errorRate, jobLines, lastCapacity, otherCalls, rangeOf, regressions, sampleSpeed, type RangeKey, type SpeedData,
  COMPUTE, computeOf, dbAlerts, fmtBytes, sampleDbHealth, type DbHealth } from "@/lib/admin/speed";
import { DataTable, DateRangePicker, Empty, ListCard, ListRow, Segmented, Skeleton } from "@/components/kit";
import type { Tone } from "@/lib/admin/signals";
import { AdminShell, useAdmin } from "../shell";
import { AdminTile, StatusWord } from "../AdminParts";

const TONE: Record<Status, Tone> = { ok: "good", watch: "watch", bad: "bad", wait: "none" };
const WORD: Record<Status, string> = { ok: "Meets goal", watch: "Close", bad: "Needs work", wait: "No taps yet" };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const when = (s: string) => new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const num = (n: number) => n.toLocaleString("en-US");

function St({ s }: { s: Status }) { return <StatusWord tone={TONE[s]}>{WORD[s]}</StatusWord>; }

export default function SpeedPage() {
  const admin = useAdmin();
  const [view, setView] = useState<"live" | "tests">("live");
  const [range, setRange] = useState<RangeKey>("24h");
  const today = iso(new Date());
  const [custom, setCustom] = useState({ from: iso(new Date(Date.now() - 6 * 86_400_000)), to: today });
  const [d, setD] = useState<SpeedData | null>(null);
  const [err, setErr] = useState("");
  const [db, setDb] = useState<DbHealth | null>(null);

  const load = useCallback(async () => {
    if (admin.gate === "demo") { setD(sampleSpeed()); setDb(sampleDbHealth()); return; }
    if (admin.gate !== "live") return;
    void rpc<DbHealth>("admin_db_health").then(setDb).catch(() => setDb(null));
    const r = rangeOf(range, new Date(), custom);
    try { setD(await rpc<SpeedData>("admin_speed", { p_from: r.from.toISOString(), p_to: r.to.toISOString() })); setErr(""); }
    catch (e) { setErr((e as Error).message); }
  }, [admin.gate, range, custom]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (admin.gate !== "live") return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => clearInterval(t);
  }, [admin.gate, load]);

  return (
    <AdminShell tab="speed" admin={admin} title="Speed" width="full">
      <div className="spd-bar">
        <Segmented label="Dashboard" value={view} onChange={setView} options={[{ value: "live", label: "Live" }, { value: "tests", label: "Load tests" }]} />
        {view === "live" && <>
          <Segmented label="Time" value={range} onChange={setRange} options={(["1h", "24h", "7d", "30d", "custom"] as const).map((k) => ({ value: k, label: k === "custom" ? "Any dates" : k }))} />
          {range === "custom" && <DateRangePicker label="Dates" from={custom.from} to={custom.to} onChange={(from, to) => setCustom({ from, to })} data-testid="speed-range" />}
        </>}
      </div>
      {err && <div className="hint err" role="alert">{err}</div>}
      {!d ? <Skeleton lines={6} /> : view === "live" ? <Live d={d} db={db} demo={admin.gate === "demo"} /> : <Tests d={d} />}
    </AdminShell>
  );
}

function Live({ d, db, demo }: { d: SpeedData; db: DbHealth | null; demo: boolean }) {
  const lines = useMemo(() => jobLines(d.jobs), [d.jobs]);
  const regs = regressions(lines);
  const other = otherCalls(d.jobs);
  const er = errorRate(d);
  const used = capacityUsed(d);
  const cap = lastCapacity(d.runs);
  const tap = statusOf(d.total.calls ? d.total.p95 : null, TAP_GOAL_MS, er);
  return (
    <div className="spd" data-testid="speed-live">
      <p className="cap">Real taps from every signed-in screen, judged on the slowest 1 in 20. {demo ? "Test version: sample numbers." : `${num(d.total.calls)} calls from ${d.total.salons} salon${d.total.salons === 1 ? "" : "s"}.`}</p>
      <div className="spd-kpis">
        <AdminTile label="Typical tap" value={secs(d.total.p50)} sub="half of taps are faster" />
        <AdminTile label="Slow 1 in 20" value={secs(d.total.p95)} sub={<St s={tap} />} />
        <AdminTile label="Errors" value={num(d.total.errors)} sub={`${(er * 100).toFixed(er && er < 0.001 ? 2 : 1)}% of calls`} />
        <AdminTile testId="capacity-used" label="Capacity used" value={used == null ? "—" : `${used}%`}
          sub={`${d.busiest ? `Busiest hour ${d.busiest.salons} salons` : "No salons yet"}${cap ? ` · test carries ${cap.capacity}` : " · no load test yet"}`} />
      </div>
      {db && <DbCard h={db} />}
      <section className="card spd-panel">
        <div className="spd-h"><div><h2 className="h3">Speed trend</h2><p className="cap">{d.step_min >= 1440 ? "Per day" : d.step_min >= 60 ? "Per hour" : `Every ${d.step_min} min`} · log scale</p></div>
          <div className="spd-legend"><span className="l50">Typical</span><span className="l95">Slow 1 in 20</span><span className="l99">Slowest 1 in 100</span><span className="lgoal">Goal 1 s</span></div></div>
        <Trend d={d} />
      </section>
      <div className="spd-two">
        <section className="card spd-panel"><h2 className="h3">Jobs people do</h2><p className="cap">Slowest 1 in 20 taps against each job&apos;s goal</p>
          <DataTable<(typeof lines)[number]> className="dt-flat dt-sm" rows={lines} rowKey={(l) => l.key} empty="No taps yet." cols={[
            { key: "job", head: "Job", type: "text", cell: (l) => l.label },
            { key: "goal", head: "Goal", cell: (l) => `under ${secs(l.goalMs)}` },
            { key: "n", head: "Taps", cell: (l) => num(l.n), zero: (l) => !l.n },
            { key: "p50", head: "Typical", cell: (l) => secs(l.p50) },
            { key: "p95", head: "Slow 1 in 20", type: "key", cell: (l) => secs(l.p95) },
            { key: "st", head: "Status", type: "text", cell: (l) => <St s={l.status} /> },
          ]} />
          {other.length > 0 && <><h3 className="spd-sub">Other calls, slowest first</h3>
            <DataTable<(typeof other)[number]> className="dt-flat dt-sm" rows={other} rowKey={(o) => o.fn} cols={[
              { key: "fn", head: "Call", type: "text", cell: (o) => <code>{o.fn}</code> },
              { key: "n", head: "Taps", cell: (o) => num(o.n) },
              { key: "p95", head: "Slow 1 in 20", type: "key", cell: (o) => secs(o.p95) },
              { key: "st", head: "Status", type: "text", cell: (o) => <St s={o.status} /> },
            ]} /></>}
        </section>
        <div className="spd-col">
          <section className="card spd-panel"><h2 className="h3">Regressions</h2><p className="cap">Jobs over their goal</p>
            {regs.length ? <ListCard look="open">{regs.map((r) => <ListRow key={r.key} title={r.label}
              meta={`${secs(r.p95)} vs goal ${secs(r.goalMs)}${r.errors ? ` · ${r.errors} errors` : ""}`} trail={<St s={r.status} />} />)}</ListCard>
              : <Empty title="All jobs meet their goal" />}
          </section>
          <section className="card spd-panel"><h2 className="h3">By salon</h2><p className="cap">Slowest first</p>
            {d.salons.length ? <ListCard look="open">{d.salons.slice(0, 12).map((s) => <ListRow key={s.id ?? "none"} title={s.name}
              meta={`${secs(s.p95)} · ${num(s.n)} taps${s.errors ? ` · ${s.errors} errors` : ""}`} trail={<St s={statusOf(s.p95, TAP_GOAL_MS, s.n ? s.errors / s.n : 0)} />} />)}</ListCard>
              : <Empty title="No taps in these dates" />}
          </section>
        </div>
      </div>
    </div>
  );
}

// Database health: disk, connections, growth. CPU + the bill live in Supabase's own usage alerts.
function DbCard({ h }: { h: DbHealth }) {
  const alerts = dbAlerts(h);
  const c = computeOf(h.max_connections);
  const next = COMPUTE[COMPUTE.findIndex((x) => x.name === c.name) + 1];
  return (
    <section className="card spd-panel" data-testid="db-health">
      <div className="spd-h"><div><h2 className="h3">Database health</h2>
        <p className="cap">{c.name} compute ({c.ram}) · {h.salons} salons · {num(h.logins)} sign-ins{next ? ` · next size ${next.name} $${next.usd}/mo` : ""}</p></div>
        <a className="spd-link" href="https://claude.ai/artifact/UTcpdzPU2JeqHjq1Pysvai" target="_blank" rel="noreferrer">Cost forecast ↗</a></div>
      <div className="ad-tiles spd-db">{alerts.map((a) => <AdminTile key={a.key} testId={`db-${a.key}`} label={a.label} value={a.value}
        sub={<><St s={a.status} /><span className="ad-mline">{a.note}</span></>} />)}</div>
      {h.tables.length > 0 && <p className="cap">Biggest tables: {h.tables.slice(0, 4).map((t) => `${t.name} ${fmtBytes(t.bytes)}`).join(" · ")}</p>}
    </section>
  );
}

function Trend({ d }: { d: SpeedData }) {
  const box = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(800);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 800)); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 240, P = { l: 44, r: 8, t: 8, b: 22 };
  const pts = d.series;
  if (!pts.length) return <Empty title="No taps in these dates" />;
  const lo = Math.log10(50), hi = Math.log10(Math.max(10_000, ...pts.map((p) => p.p99)));
  const y = (v: number) => P.t + (1 - (Math.log10(Math.max(v, 50)) - lo) / (hi - lo)) * (H - P.t - P.b);
  const x = (i: number) => P.l + (pts.length < 2 ? (w - P.l - P.r) / 2 : i * (w - P.l - P.r) / (pts.length - 1));
  const line = (k: "p50" | "p95" | "p99") => pts.map((p, i) => `${x(i)},${y(p[k])}`).join(" ");
  const ticks = [100, 1000, 10_000, 100_000].filter((v) => Math.log10(v) <= hi + 0.01);
  const labels = [0, Math.floor(pts.length / 2), pts.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <svg ref={box} className="spd-chart" viewBox={`0 0 ${w} ${H}`} role="img" aria-label="Speed over time">
      {ticks.map((v) => <g key={v}><line x1={P.l} x2={w - P.r} y1={y(v)} y2={y(v)} className="g" /><text x={P.l - 6} y={y(v) + 4} textAnchor="end">{secs(v)}</text></g>)}
      <line x1={P.l} x2={w - P.r} y1={y(TAP_GOAL_MS)} y2={y(TAP_GOAL_MS)} className="goal" />
      <polyline className="p99" points={line("p99")} /><polyline className="p95" points={line("p95")} /><polyline className="p50" points={line("p50")} />
      {labels.map((i) => <text key={i} x={x(i)} y={H - 4} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"}>{when(pts[i].t)}</text>)}
    </svg>
  );
}

function Tests({ d }: { d: SpeedData }) {
  const cap = lastCapacity(d.runs);
  const capS: Status = !cap ? "wait" : (cap.capacity ?? 0) >= CAPACITY_GOAL ? "ok" : (cap.capacity ?? 0) >= CAPACITY_GOAL / 2 ? "watch" : "bad";
  const max = Math.max(CAPACITY_GOAL * 1.2, ...d.runs.map((r) => r.capacity ?? 0));
  return (
    <div className="spd" data-testid="speed-tests">
      <p className="cap">The same fake test every run (test database, same salons, same pace), so each run is fair to the last. Never compared to live.</p>
      <div className="spd-two">
        <section className="card spd-panel"><span className="cap">Capacity: busy salons at once</span>
          <b className="spd-big">{cap ? (cap.capacity ?? "—") : "—"}</b><St s={capS} />
          <p className="cap">The most salons on a busy Saturday where every job meets its goal. Goal {CAPACITY_GOAL}.</p></section>
        <section className="card spd-panel"><h2 className="h3">Capacity by run</h2>
          {d.runs.length ? <ul className="spd-runs">{[...d.runs].reverse().map((r) => <li key={r.id}><span>{r.name}<span className="cap">{when(r.at)}</span></span>
            <span className="spd-track"><i style={{ width: `${((r.capacity ?? 0) / max) * 100}%` }} className={(r.capacity ?? 0) >= CAPACITY_GOAL ? "ok" : "bad"} /><em style={{ left: `${(CAPACITY_GOAL / max) * 100}%` }} /></span>
            <b>{r.capacity ?? "—"}</b></li>)}</ul> : <Empty title="No load test saved yet" />}
        </section>
      </div>
      <section className="card spd-panel"><h2 className="h3">Runs</h2>
        {d.runs.length ? <DataTable<(typeof d.runs)[number]> className="dt-flat dt-sm" rows={d.runs} rowKey={(r) => r.id} cols={[
          { key: "run", head: "Run", type: "text", cell: (r) => <b>{r.name}</b> },
          { key: "when", head: "When", type: "text", cell: (r) => when(r.at) },
          { key: "screens", head: "Screens in", cell: (r) => r.summary.screens != null ? `${r.summary.screens} of ${r.summary.screensWanted ?? "?"}` : "—" },
          { key: "p50", head: "Typical", cell: (r) => r.summary.p50 != null ? secs(r.summary.p50) : "—" },
          { key: "p95", head: "Slow 1 in 20", type: "key", cell: (r) => r.summary.p95 != null ? secs(r.summary.p95) : "—" },
          { key: "err", head: "Errors", cell: (r) => r.summary.errors != null ? num(r.summary.errors) : "—", zero: (r) => !r.summary.errors },
          { key: "note", head: "Notes", type: "text", cell: (r) => <>{r.summary.note ?? ""}{r.summary.url && <> · <a href={r.summary.url} target="_blank" rel="noreferrer">Report ↗</a></>}</> },
        ]} />
          : <Empty title="No load test saved yet" />}
      </section>
    </div>
  );
}
