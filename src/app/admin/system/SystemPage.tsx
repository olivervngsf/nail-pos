"use client";
// Founder Admin · System (board A6; System Design "Running smooth", issue #22). Oliver + Elang only; salons never see it.
// Tiles: Stripe messages, payments matched, admins with 2-step, our costs vs income. "Running smooth" list worst first:
// live facts (2-step, texting 10DLC, Stripe) + checks we tick by hand with a note (backups, restore test, Sentry, uptime…).
// Our monthly costs typed in by hand. Data: admin_system / admin_check_set / admin_cost_set (migration admin_system).
import { useCallback, useEffect, useMemo, useState } from "react";
import { homeFor, myMemberships, rpc } from "@/lib/auth";
import { api } from "@/lib/api";
import { income } from "@/lib/admin/health";
import * as Sentry from "@sentry/nextjs";
import { STATUS_LABEL, checks, sampleSystem, sortChecks, summary, totalCents, type Check, type CheckStatus, type Cost, type SystemFacts } from "@/lib/admin/system";
import { Avatar, Button, Chip, Drawer, Field, ListCard, ListRow, Skeleton } from "@/components/kit";
import type { Tone } from "@/lib/admin/signals";
import { AdminTile, StatusWord } from "../AdminParts";
import { lockDemo, savedPass } from "@/lib/demoGate";
import { DEMO_PEOPLE, openDemoAs } from "@/lib/demoAdmin";
import { AdminShell, useAdmin } from "../shell";

const CACHE = "nailpos.admin.system";
const TONE: Record<CheckStatus, Tone> = { ok: "good", warn: "watch", bad: "bad", not_set: "none" };
const SUM_TONE: Record<string, Tone> = { good: "good", warn: "watch", bad: "bad" };
const $ = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function SystemPage() {
  const admin = useAdmin();
  const [f, setF] = useState<SystemFacts | null>(null);
  const [edit, setEdit] = useState<Check | null>(null);
  const [costs, setCosts] = useState(false);

  const load = useCallback(async () => {
    if (admin.gate === "demo") { setF((cur) => cur ?? sampleSystem()); return; }
    if (admin.gate !== "live") return;
    try {
      const s = await rpc<SystemFacts>("admin_system");
      setF(s);
      try { localStorage.setItem(CACHE, JSON.stringify(s)); } catch { /* private mode */ }
    } catch {
      try { const c = localStorage.getItem(CACHE); if (c) setF(JSON.parse(c)); } catch { /* ignore */ }
    }
  }, [admin.gate]);
  useEffect(() => { void load(); }, [load]);

  const list = useMemo(() => (f ? sortChecks(checks(f)) : []), [f]);
  const sum = summary(list);
  const inc = admin.data ? income(admin.data).cents : 0;

  const saveCheck = async (c: Check, status: CheckStatus, note: string) => {
    if (admin.gate === "demo" || !f) {
      setF((x) => x && { ...x, checks: [...x.checks.filter((r) => r.key !== c.key), { key: c.key, status, note, at: new Date().toISOString(), by: "You" }] });
    } else {
      try { await rpc("admin_check_set", { p_key: c.key, p_status: status, p_note: note }); await load(); }
      catch (e) { return admin.say((e as Error).message); }
    }
    setEdit(null); admin.say(`${c.title}: ${STATUS_LABEL[status]}`);
  };
  const saveCost = async (name: string, cents: number | null) => {
    if (!f) return;
    if (admin.gate === "demo") {
      setF({ ...f, costs: [...f.costs.filter((c) => c.name !== name), ...(cents === null ? [] : [{ name, cents }])].sort((a, b) => b.cents - a.cents) });
      return;
    }
    try { await rpc("admin_cost_set", { p_month: f.month, p_name: name, p_cents: cents }); await load(); }
    catch (e) { admin.say((e as Error).message); }
  };

  const monthName = f ? new Date(`${f.month}T12:00:00`).toLocaleDateString("en-US", { month: "short" }) : "";
  const spend = f ? totalCents(f.costs) : 0;
  const twoStep = f ? f.admins.filter((a) => a.twoStep).length : 0;

  return (
    <AdminShell tab="system" admin={admin} title="System"
      actions={f && <StatusWord tone={SUM_TONE[sum.level] ?? "none"} testId="system-summary">{sum.text}</StatusWord>}>
      {!f ? <Skeleton lines={4} /> : (
        <>
          <section className="ad-tiles" aria-label="System at a glance">
            {[
              { label: "Stripe messages · 24h", value: String(f.stripe.day), sub: f.stripe.last ? `${f.stripe.week} in 7 days · last ${when(f.stripe.last)}` : "None yet (webhook set?)" },
              { label: "Payments matched · 7 days", value: f.stripe.payWeek ? `${f.stripe.payMatched}/${f.stripe.payWeek}` : "—", sub: f.stripe.payWeek > f.stripe.payMatched ? `${f.stripe.payWeek - f.stripe.payMatched} without a ticket: check` : "Every card payment has its ticket" },
              { label: "2-step login · admins", value: `${twoStep}/${f.admins.length}`, sub: f.admins.map((a) => `${a.name} ${a.twoStep ? "✓" : "✗"}`).join(" · ") || "No admins" },
              { label: `Our costs · ${monthName}`, value: $(spend), sub: `vs ${$(inc)} income${spend > inc ? ` · ${$(spend - inc)} short` : ""}` },
            ].map((k) => <AdminTile key={k.label} label={k.label} value={k.value} sub={k.sub} testId={`tile-${k.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}`} />)}
          </section>

          <StripeHooks live={admin.gate === "live"} say={admin.say} />
          <DemoLogins live={admin.gate === "live"} say={admin.say} />

          <div className="ad-split">
            <section className="ad-wide-col" aria-label="Running smooth checks">
              <ListCard look="card" data-testid="system-checks" title={<span className="ad-lh">Running smooth checks<span className="cap">Tap one to tick it</span></span>}>
                {list.map((c) => (
                  <ListRow key={c.key} data-testid={`check-${c.key}`} onClick={c.auto ? undefined : () => setEdit(c)}
                    title={<>{c.title}{c.auto && <span className="cap"> · live</span>}</>}
                    meta={<>{c.note || c.how}{c.at && !c.auto && <span className="ad-mline">Checked {when(c.at)}{c.by ? ` by ${c.by}` : ""}</span>}</>}
                    trail={<StatusWord tone={TONE[c.status]}>{STATUS_LABEL[c.status]}</StatusWord>} />
                ))}
              </ListCard>
            </section>

            <section className="ad-side" aria-label="Our costs">
              <ListCard look="card" data-testid="system-costs" title={<span className="ad-lh">Our costs · {monthName}<Button size="sm" onClick={() => setCosts(true)}>Edit</Button></span>}>
                {f.costs.map((c) => <ListRow key={c.name} title={c.name} value={$(c.cents)} />)}
                {!f.costs.length && <ListRow title={<span className="cap">No costs typed in for {monthName} yet.</span>} />}
                <ListRow kind="total" title="Total" value={$(spend)} />
              </ListCard>
              <p className="cap ad-foot">Stripe $0: salons pay their own card fees. Full list: Running costs doc.</p>
            </section>
          </div>
        </>
      )}
      {edit && <CheckDrawer c={edit} onClose={() => setEdit(null)} onSave={saveCheck} />}
      {costs && f && <CostsDrawer f={f} onClose={() => setCosts(false)} onSave={saveCost} />}
    </AdminShell>
  );
}

function CheckDrawer({ c, onClose, onSave }: { c: Check; onClose: () => void; onSave: (c: Check, s: CheckStatus, note: string) => Promise<void> }) {
  const [status, setStatus] = useState<CheckStatus>(c.status === "not_set" ? "ok" : c.status);
  const [note, setNote] = useState(c.note.replace(/ · over \d+ months ago: do it again$/, ""));
  const [busy, setBusy] = useState(false);
  return (
    <Drawer title={c.title} onClose={onClose}
      footer={<Button variant="primary" block disabled={busy} data-testid="check-save" onClick={async () => { setBusy(true); await onSave(c, status, note.trim()); setBusy(false); }}>Save · checked today</Button>}>
      <p className="cap">{c.how}</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {(["ok", "warn", "bad", "not_set"] as CheckStatus[]).map((s) => <Chip key={s} on={status === s} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}</Chip>)}
      </div>
      {c.key === "sentry" && <SentryTest />}
      <Field id="check-note" label="What you checked (short)" placeholder="e.g. restore took 4 min, salon opened fine" value={note} onChange={(e) => setNote(e.target.value)} />
    </Drawer>
  );
}

// Sends one browser error + one server error so we can see them arrive in Sentry (≈1 min).
function SentryTest() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setMsg("");
    const browserOn = !!Sentry.getClient();
    if (browserOn) { Sentry.captureException(new Error("PolishOS test error (browser) · sent from Admin → System")); await Sentry.flush(3000); }
    let serverOn = false;
    // POST (an empty body): the route only answers POST.
    try { serverOn = !!(await api<{ on: boolean }>("/api/admin/sentry-test", {})).on; } catch { /* shown below */ }
    setMsg(browserOn && serverOn ? "Sent 2 test errors (browser + server). They show on sentry.io in about a minute."
      : browserOn || serverOn ? `Only the ${browserOn ? "browser" : "server"} side is on. Check both Sentry settings in Vercel, then redeploy.`
      : "Sentry is off on this site: no Sentry address (DSN) in Vercel yet.");
    setBusy(false);
  };
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <Button size="sm" disabled={busy} data-testid="sentry-test" onClick={run}>{busy ? "Sending…" : "Send a test error"}</Button>
      {msg && <p className="cap" data-testid="sentry-test-result" role="status">{msg}</p>}
    </div>
  );
}

function CostsDrawer({ f, onClose, onSave }: { f: SystemFacts; onClose: () => void; onSave: (name: string, cents: number | null) => Promise<void> }) {
  const [name, setName] = useState("");
  const [amt, setAmt] = useState("");
  const cents = (s: string) => Math.round(parseFloat(s.replace(/[$,]/g, "")) * 100);
  const add = async () => {
    if (!name.trim() || !(cents(amt) >= 0)) return;
    await onSave(name.trim(), cents(amt)); setName(""); setAmt("");
  };
  const copyLast = async () => { for (const c of f.lastCosts as Cost[]) if (!f.costs.some((x) => x.name === c.name)) await onSave(c.name, c.cents); };
  return (
    <Drawer title="Our costs this month" onClose={onClose} footer={<Button block onClick={onClose}>Done</Button>}>
      <p className="cap">What we pay each month (from the bills). Same name = change it; × = remove.</p>
      <ListCard look="card">
        {f.costs.map((c) => (
          <ListRow key={c.name} title={c.name} value={$(c.cents)}
            trail={<Button size="sm" variant="ghost" aria-label={`Remove ${c.name}`} onClick={() => void onSave(c.name, null)}>×</Button>} />
        ))}
        {!f.costs.length && <ListRow title={<span className="cap">Nothing yet.</span>} />}
      </ListCard>
      {!!f.lastCosts.length && <Button size="sm" onClick={() => void copyLast()}>Copy last month’s lines</Button>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: 10 }}>
        <Field id="cost-name" label="What" placeholder="Supabase" value={name} onChange={(e) => setName(e.target.value)} />
        <Field id="cost-amt" label="$ / month" inputMode="decimal" placeholder="25" value={amt} onChange={(e) => setAmt(e.target.value)} />
      </div>
      <Button variant="primary" onClick={() => void add()} data-testid="cost-add">Add / change</Button>
    </Drawer>
  );
}

type Hook = { kind: "payments" | "billing"; url: string; on: boolean; events: number; missing: string[]; secret: "env" | "saved" | "none" };
const HOOK_NAME = { payments: "Card payments (salon accounts)", billing: "Plans + text credit (our account)" };

/** Our two Stripe webhooks: are they there, listening for every event, and do we hold their secret? One tap fixes both. */
function StripeHooks({ live, say }: { live: boolean; say: (m: string) => void }) {
  const [r, setR] = useState<{ test: boolean; realSite: boolean; hooks: Hook[] } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const call = useCallback(async (action: "status" | "setup") => {
    setErr("");
    try { setR(await api("/api/admin/stripe-webhooks", { action })); if (action === "setup") say("Stripe webhooks set up"); }
    catch (e) { setErr((e as Error).message); }
  }, [say]);
  useEffect(() => { if (live) void call("status"); }, [live, call]);
  if (!live) return null;
  const ok = (h: Hook) => h.on && !h.missing.length && h.secret !== "none";
  const allOk = !!r && r.hooks.every(ok);
  return (
    <ListCard look="card" aria-label="Stripe webhooks" data-testid="stripe-hooks"
      title={<span className="ad-lh">Stripe webhooks{r && <span className="cap">{r.test ? "test mode" : "live mode"}</span>}
        <span className="ad-lh-r">
          {r && <StatusWord tone={allOk ? "good" : "watch"}>{allOk ? "All set" : "Needs setup"}</StatusWord>}
          {r && !allOk && <Button size="sm" variant="primary" disabled={busy || !r.realSite} data-testid="hooks-setup"
            onClick={async () => { setBusy(true); await call("setup"); setBusy(false); }}>{busy ? "Setting up…" : "Set up webhooks"}</Button>}
        </span></span>}>
      {!r && !err && <ListRow title={<span className="cap">Checking Stripe…</span>} />}
      {r?.hooks.map((h) => (
        <ListRow key={h.kind} data-testid={`hook-${h.kind}`} title={HOOK_NAME[h.kind]}
          meta={<>{h.url}{h.events ? ` · ${h.events} events` : ""}{h.missing.length && h.events ? ` · ${h.missing.length} missing` : ""}</>}
          trail={<StatusWord tone={ok(h) ? "good" : "watch"}>{!h.events ? "Not made" : !h.on ? "Turned off" : h.secret === "none" ? "Secret unknown" : h.missing.length ? "Missing events" : "On"}</StatusWord>} />
      ))}
      {r && !r.realSite && !allOk && <ListRow title={<span className="cap">Open this page on polishosapp.com to set them up (preview links come and go).</span>} />}
      {err && <ListRow title={<span className="hint err">{err}</span>} />}
    </ListCard>
  );
}

/** Demo logins (Lotus Demo Nails): one tap opens the demo as a person (src/lib/demoAdmin.ts). Any other device asking
 *  for a demo number is refused, and an open demo login there is signed out (src/lib/demoLock.ts). */
function DemoLogins({ live, say }: { live: boolean; say: (m: string) => void }) {
  const [exp, setExp] = useState<number | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { setExp(savedPass()?.exp ?? null); }, []);
  const until = exp ? new Date(exp).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
  const open = async (phone: string) => {
    if (!live) { say("Test version: on polishosapp.com this opens Lotus Demo Nails as that person"); return; }
    setBusy(phone); setErr("");
    const e = await openDemoAs(phone);
    if (e) { setBusy(""); setErr(e); return; }
    location.assign(homeFor(await myMemberships().catch(() => [])));
  };
  return (
    <ListCard look="card" aria-label="Demo logins" data-testid="demo-logins"
      title={<span className="ad-lh">Open the demo<span className="cap">Lotus Demo Nails · you sign out of admin</span>
        {exp && <span className="ad-lh-r">
          <StatusWord tone="watch" testId="demo-state">{`Open on this device until ${until}`}</StatusWord>
          <Button size="sm" data-testid="demo-lock" onClick={() => { lockDemo(); setExp(null); say("Demo logins locked on this device"); }}>Lock now</Button>
        </span>}</span>}>
      {DEMO_PEOPLE.map((p, i) => (
        <ListRow key={p.phone} lead={<Avatar name={p.name} />} title={p.name} meta={p.role}
          trail={<Button size="sm" variant={i === 0 ? "primary" : undefined} disabled={!!busy} data-testid={`demo-open-${p.role.toLowerCase().replace(/\s+/g, "-")}`}
            onClick={() => void open(p.phone)}>{busy === p.phone ? "Opening…" : `Open as ${p.name}`}</Button>} />
      ))}
      {err && <ListRow title={<span className="hint err" role="alert">{err}</span>} />}
    </ListCard>
  );
}
