"use client";
/* eslint-disable react/jsx-key -- step views return a [footer, body] pair, not a list */
// Salon setup = 3 short steps (Dec 14, onboarding A + C, board https://claude.ai/artifact/UCcwX3EEFogh32rWxEeUaj):
// 1 Your salon · 2 Menu · 3 Team, then the salon is open. Payments, card reader, printer, devices and clients are
// NOT wizard steps any more: each has one home in Settings, listed on the "set up" screen (and the Today checklist).
// The main button always says what's missing (law: goal-gradient, T-rules: verb buttons, never grey without a reason).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import PhoneCodeLogin from "@/components/PhoneCodeLogin";
import SetupChecklist from "@/components/SetupChecklist";
import { factsFromSetup } from "@/lib/onboarding/checklist";
import { SMS_ON, amPlatformAdmin, homeFor, isSignedIn, myMemberships, rpc } from "@/lib/auth";
import { applyAdminPrefill, applyPrefill, type InviteFacts } from "@/lib/onboarding/prefill";
import { dropQueued } from "@/lib/offline/outbox";
import { queueSave, withIds } from "./sync";
import { importMenu, shrinkPhoto } from "./menuImport";
import { Banner, DataTable, Dialog, ListCard, ListRow, Segmented, SyncPill, TimePicker, Toast, useSyncState, type DtCol } from "@/components/kit";
import { useLang } from "@/components/AppProviders";
import { useStored } from "@/lib/useStored";
import { addressOk, parseAddress } from "@/lib/stripe/address";
import {
  STEPS, STATES, fmtHours, fmtPhone, fmtTime, hoursSummary, initials, newInviteCode, phoneOk, toMin,
  type PayType, type Service,
} from "@/lib/onboarding/data";
import { initialSetup, SETUP_KEY, type NewStaff, type SetupState } from "./state";

type Set = (fn: (s: SetupState) => SetupState) => void;
type T = ReturnType<typeof useTranslations>;
const DONE = STEPS.length; // s.step === 3 = finished (saved to the database as setup_step 9)

export default function SetupWizard() {
  const router = useRouter();
  const [s, setS, { ready, reset }] = useStored<SetupState>(SETUP_KEY, initialSetup);
  const set: Set = (fn) => setS((prev) => fn(prev));
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const say = (text: string, undo?: () => void) => setToast({ text, undo });

  // Stable ids for the database, and skip sign-in when this device is already signed in.
  useEffect(() => {
    if (!ready) return;
    // "Set up your salon" from sign-in (?new=1) = a fresh start, never the salon this browser set up before (Dec 16, Oliver saw "Lotus is set up").
    if (new URLSearchParams(location.search).get("new") === "1" && s.stage === "wizard") { setS(withIds(initialSetup())); history.replaceState(null, "", "/setup"); return; }
    // Real sign-in: the device copy belongs to whoever was signed in. Signed out now = start over at sign-in.
    if (SMS_ON && s.stage === "wizard") void isSignedIn().then((yes) => { if (!yes) setS(withIds(initialSetup())); });
    // A device that was halfway through the old 10-step setup: steps 4–9 are Settings now, so it lands on "set up".
    if (s.step > DONE) setS((p) => ({ ...p, step: DONE }));
    if (!s.salonId || s.menu.some((m) => !m.id) || s.staff.some((p) => !p.id)) setS((p) => withIds(p));
    // Already signed in: go back to the salon you started (never make a second one), or to Today if it's done.
    if (s.stage !== "wizard") void (async () => {
      // Test copy: arriving from an invite = already signed in with the invite's phone.
      if (!SMS_ON && new URLSearchParams(location.search).get("from") === "invite") return setS((p) => ({ ...withIds(p), stage: "wizard" }));
      if (!(await isSignedIn())) return;
      const ms = SMS_ON ? await myMemberships().catch(() => []) : [];
      const owned = ms.find((m) => m.role === "owner");
      if (owned && owned.setup_step >= 9) return router.replace("/today");
      // Salons are made by PolishOS (invite only): no salon of your own → your home, /admin (us) or the invite code screen.
      if (SMS_ON && !owned) return router.replace(homeFor(ms, !ms.length && (await amPlatformAdmin())));
      setS((p) => ({ ...withIds(owned ? { ...p, salonId: owned.salon_id } : p), stage: "wizard" }));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  // Signed in for real: the wizard must point at a salon this person owns or manages (salons are invite only).
  const [noInvite, setNoInvite] = useState(false);
  useEffect(() => {
    if (!ready || !SMS_ON || s.stage !== "wizard") return;
    void (async () => {
      if (!(await isSignedIn())) return;
      const mine = await myMemberships().catch(() => null);
      if (!mine) return; // offline: keep going, the queue sends later
      if (mine.some((m) => m.salon_id === s.salonId && (m.role === "owner" || m.role === "manager"))) return setNoInvite(false);
      const owned = mine.find((m) => m.role === "owner");
      await dropQueued("setup.save"); // saves aimed at the wrong salon would never go through
      if (owned) {
        if (owned.setup_step >= 9) return router.replace("/today");
        setS((p) => ({ ...p, salonId: owned.salon_id }));
        return;
      }
      if (await amPlatformAdmin()) return router.replace("/admin");
      setNoInvite(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, s.stage, s.salonId]);
  // Onboarding part 1: start from what PolishOS already knows (the invite's facts). Once per salon; never overwrites typing.
  useEffect(() => {
    if (!ready || s.stage !== "wizard" || s.fromInvite || noInvite) return;
    void (async () => {
      let facts: InviteFacts | null = null;
      if (SMS_ON) {
        if (!s.salonId || !(await isSignedIn())) return;
        try { facts = await rpc<InviteFacts | null>("setup_prefill", { p_salon: s.salonId }); } catch { return; } // offline: try next time
      } else if (new URLSearchParams(location.search).get("from") === "invite") {
        facts = { name: "Lotus Nails", phone: "+14085550199", address: "1550 S Bascom Ave, Campbell, CA 95008", owner_name: "Lan Nguyen", owner_phone: "+14085550110" };
      }
      setS((p) => {
        const { state, filled } = applyPrefill(p, facts);
        const staff = state.staff.map((m) => (m.role === "Owner" && (!m.name.trim() || m.name === "Owner")
          ? { ...m, name: state.ownerName || m.name, phone: m.phone || state.ownerPhone } : m));
        // Part 5: hours, menu + team Founder Admin filled before the invite.
        const admin = applyAdminPrefill({ ...state, staff }, facts);
        return { ...admin.state, fromInvite: [...filled, ...admin.filled] };
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, s.stage, s.salonId, noInvite]);
  // Save to the database (through the offline queue) every time the step changes.
  useEffect(() => {
    // Wait for what PolishOS filled in first: an early save would replace the admin's hours, menu + team with the defaults.
    if (ready && s.stage === "wizard" && !noInvite && s.fromInvite) queueSave(withIds(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, s.stage, s.step, s.salonId, noInvite, !!s.fromInvite]);

  if (!ready) return <div className="wiz" aria-busy="true" />;
  if (s.stage !== "wizard") return <SignIn s={s} set={set} />;
  if (noInvite) return <NoInvite />;
  if (s.step >= DONE) return <SetUp s={s} />;
  return <Wizard s={s} set={set} say={say} toast={toast} setToast={setToast} reset={reset} />;
}

/** English / Tiếng Việt for the owner too (Dec 14: owners are often Vietnamese first). Saved on this device. */
function LangSwitch() {
  const { lang, setLang } = useLang();
  return <Segmented label="Language" value={lang} onChange={setLang} options={[{ value: "en", label: "English" }, { value: "vi", label: "Tiếng Việt" }]} />;
}

/* Signed in, but no salon to set up: salons are added by the PolishOS team, the owner gets an invite link + code. */
function NoInvite() {
  const t = useTranslations("setup");
  return (
    <Centered>
      <div className="logo" style={{ margin: 0 }}>P</div>
      <h1 className="h1" style={{ margin: 0 }}>{t("noInvite.title")}</h1>
      <p className="cap" style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>{t("noInvite.body")}</p>
      <Link className="btn primary" href="/login">{t("noInvite.other")}</Link>
      <div className="cap">{t("noInvite.help")}</div>
    </Centered>
  );
}

/* ---------- sign up / sign in ---------- */
function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main style={{ minHeight: "var(--vh-min)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div className="card pad in" style={{ width: "100%", maxWidth: 420, padding: 28, gap: 16 }}>{children}</div>
    </main>
  );
}

function SignIn({ s, set }: { s: SetupState; set: Set }) {
  const t = useTranslations("setup");
  const router = useRouter();
  const [err, setErr] = useState("");
  const enter = (salonId?: string) => set((p) => ({
    ...p, stage: "wizard", salonId: salonId ?? p.salonId,
    staff: p.staff.length ? p.staff : [{ id: crypto.randomUUID(), name: p.ownerName || "Owner", phone: p.ownerPhone, role: "Owner", status: "You" }],
  }));
  const done = async () => {
    if (!SMS_ON) return enter();
    try {
      const owned = (await myMemberships()).find((m) => m.role === "owner");
      if (owned && owned.setup_step >= 9) return router.replace("/today");
      if (owned) return enter(owned.salon_id); // keep setting up the salon you already started
      const ms = await myMemberships();
      return router.replace(homeFor(ms, !ms.length && (await amPlatformAdmin())));
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Centered>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div className="logo" style={{ margin: 0 }}>P</div>
        <span className="sp" style={{ flex: 1 }} />
        <LangSwitch />
      </div>
      <PhoneCodeLogin
        phone={s.ownerPhone} setPhone={(v) => set((p) => ({ ...p, ownerPhone: v }))} onDone={done} title={t("signIn.title")}
        extra={<>
          <div>
            <label className="lbl" htmlFor="on">{t("signIn.name")}</label>
            <input className="inp" id="on" autoComplete="name" value={s.ownerName} onChange={(e) => set((p) => ({ ...p, ownerName: e.target.value }))} />
          </div>
          <div>
            <label className="lbl" htmlFor="em">{t("signIn.email")}</label>
            <input className="inp" id="em" type="email" autoComplete="email" value={s.ownerEmail} onChange={(e) => set((p) => ({ ...p, ownerEmail: e.target.value }))} />
          </div>
        </>}
      />
      {err && <div className="hint err" role="alert">{err}</div>}
      <div className="cap">{t("signIn.pilot")} <Link href="/login">{t("signIn.have")}</Link></div>
    </Centered>
  );
}

/* ---------- wizard shell ---------- */
type WizProps = {
  s: SetupState; set: Set; say: (t: string, undo?: () => void) => void;
  toast: { text: string; undo?: () => void } | null; setToast: (t: null) => void; reset: () => void;
};
/** The main button: `need` = what's still missing, shown ON the button (never a grey button without a reason). */
type Foot = { label: string; need?: string; onNext?: () => void; title?: string };

function Wizard({ s, set, say, toast, setToast, reset }: WizProps) {
  const t = useTranslations("setup");
  const [askReset, setAskReset] = useState(false);
  const step = Math.min(s.step, DONE - 1);
  const go = (i: number) => set((p) => ({ ...p, step: Math.max(0, Math.min(DONE, i)) }));
  const next = () => go(step + 1);
  const salon = s.salonName || t("yourSalon");
  const { lang } = useLang();
  const props = { s, set, say, next, go, t, lang };
  const [foot, body] = STEP_VIEWS[step](props);

  // Move focus to the new step's heading (keyboard + screen reader users).
  const head = useRef<HTMLDivElement>(null);
  useEffect(() => { head.current?.querySelector<HTMLElement>(".sw-t")?.focus(); head.current?.scrollTo?.(0, 0); }, [step]);

  // Look = the Settings window (Dec 15, Oliver picked A on https://claude.ai/artifact/3Cfb5Zs1uAgeRTHGrJ5EMi): setup opens
  // in the same window the owner will use every week, over the (still empty) app. Steps = the window's menu, ONE dark
  // button top right (pinned at the bottom on phones), Saved only for a moment, kit Banner/Dialog/rows (DESIGN.md F2, R5).
  const title = foot.title ?? t(`step.${STEPS[step]}`);
  return (
    <div className="sw-app">
      <div className="sw-ghost" aria-hidden="true"><i className="g-rail" /><i className="g-bar" /><i className="g-a" /><i className="g-b" /><i className="g-c" /></div>
      <div className="sw-scrim" />
      <div className="sw-win" role="dialog" aria-modal="true" aria-labelledby="sw-title">
        <header className="sw-h">
          <span className="sw-ht">{t("win.title", { salon })}</span>
          <span className="cap sw-step" data-testid="setup-stepof">· {t("stepOf", { n: step + 1, total: DONE })}</span>
          <span className="sp" />
          <span className="sw-lang"><LangSwitch /></span>
        </header>
        <nav className="sw-menu" aria-label={t("stepsLabel")}>
          {STEPS.map((k, i) => {
            const sub = stepStatus(s, i, t);
            return (
              <button key={k} type="button" className={`mi st ${i < step ? "done" : i === step ? "on" : ""}`} aria-current={i === step ? "step" : undefined} onClick={() => go(i)}>
                <span className="n" aria-hidden="true">{i < step ? "✓" : i + 1}</span>
                <span className="mi-t">{t(`step.${k}`)}{sub && <small>{sub.text}</small>}</span>
              </button>
            );
          })}
          <hr />
          <div className="mi mi-x mi-lang"><span className="mi-t">{t("win.language")}</span><LangSwitch /></div>
          <a className="mi mi-x" href="mailto:support@polishosapp.com"><span className="mi-t">{t("win.help")}</span><span className="mi-v">{t("win.helpWho")}</span></a>
          <button type="button" className="mi mi-x" onClick={() => setAskReset(true)}><span className="mi-t">{t("startOver")}</span></button>
        </nav>
        <div className="sw-body in" key={step} ref={head}>
          <div className="sw-ph">
            <h1 className="sw-t" id="sw-title" tabIndex={-1}>{title}</h1>
            <SetupSaved step={step} />
            <button className="btn primary sw-go" type="button" data-testid="setup-next" disabled={!!foot.need} onClick={foot.onNext ?? next}>{foot.need ?? foot.label}</button>
          </div>
          {body}
        </div>
      </div>
      {toast && <Toast key={toast.text} onDone={() => setToast(null)}
        action={toast.undo ? { label: t("undo"), onClick: () => { toast.undo?.(); setToast(null); } } : undefined}>{toast.text}</Toast>}
      {askReset && (
        <Dialog title={t("reset.title")} onClose={() => setAskReset(false)} footer={<>
          <button type="button" className="btn" onClick={() => setAskReset(false)}>{t("reset.keep")}</button>
          <span className="sp" style={{ flex: 1 }} />
          <button type="button" className="btn" style={{ color: "var(--red-text)" }} onClick={() => { setAskReset(false); reset(); }}>{t("reset.go")}</button>
        </>}>{t("reset.body")}</Dialog>
      )}
    </div>
  );
}

/** Settings rule R5: "Saved" shows for a moment after a step is saved, never resting. Offline / not sent yet = the
 *  shared SyncPill stays (nothing lost, and the owner can see it). */
function SetupSaved({ step }: { step: number }) {
  const t = useTranslations("setup");
  const sync = useSyncState();
  const [flash, setFlash] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setFlash(true);
    const h = setTimeout(() => setFlash(false), 1600);
    return () => clearTimeout(h);
  }, [step]);
  if (!sync.online || sync.parked) return <SyncPill />;
  return <span className={`sw-saved ${flash ? "on" : ""}`} aria-live="polite">{flash ? `✓ ${t("win.saved")}` : ""}</span>;
}

type StepProps = { s: SetupState; set: Set; say: (t: string, undo?: () => void) => void; next: () => void; go: (i: number) => void; t: T; lang: string };
type StepView = (p: StepProps) => [Foot, React.ReactNode];

/** One short line under each step in the side list: what's set up so far. */
export function stepStatus(s: SetupState, i: number, t: T): { text: string; good?: boolean } | null {
  const staff = s.staff.filter((p) => p.status !== "You");
  switch (i) {
    case 0: return s.salonName.trim() ? { text: s.salonName.trim() } : null;
    case 1: return s.svcStage === "review" && s.menu.length ? { text: t("sub.services", { n: s.menu.filter((m) => m.on).length }) } : null;
    case 2: return staff.length ? { text: t("sub.team", { n: staff.length }) } : null;
    default: return null;
  }
}

const DAYS_VI: Record<string, string> = { Mon: "T2", Tue: "T3", Wed: "T4", Thu: "T5", Fri: "T6", Sat: "T7", Sun: "CN" };

/* 1. Your salon
   Dec 15 (Oliver: "use Twenty + design rules on this page"): a filled-in fact = one quiet row, tap it to fix it
   (Twenty record view; recognition over recall, cognitive load). Empty or wrong = the field stays open.
   State follows the address (Tesler). Hours = one summary line until you open them (progressive disclosure).
   One coloured note at most (Von Restorff); the state's tip rule is a grey line under State. */
const SalonInfo: StepView = (p) => {
  const { s, t, lang } = p;
  const day = (d: string) => (lang === "vi" ? DAYS_VI[d] ?? d : d);
  const badDay = s.hours.find((h) => h.on && toMin(h.close) <= toMin(h.open));
  // Card readers + texting registration need a full address (street, city, ZIP).
  const addrOk = addressOk(parseAddress(s.address, s.state));
  const need = !s.salonName.trim() ? t("need.name")
    : !s.address.trim() ? t("need.address")
    : !addrOk ? t("need.zip")
    : badDay ? t("need.hours", { day: day(badDay.day) })
    : undefined;
  const known = (s.fromInvite ?? []).some((k) => k === "salonName" || k === "address" || k === "salonPhone");
  return [{ label: known ? t("next.looksRight") : t("next.menu"), need, title: t("salon.title") }, <SalonForm key="salon" {...p} known={known} day={day} />];
};

const STATE_NAMES: Record<string, string> = { CA: "California", NY: "New York", TX: "Texas", FL: "Florida", WA: "Washington", NV: "Nevada", AZ: "Arizona", OR: "Oregon", MN: "Minnesota", IL: "Illinois", GA: "Georgia", NJ: "New Jersey", PA: "Pennsylvania", MA: "Massachusetts", VA: "Virginia", NC: "North Carolina", CO: "Colorado", MI: "Michigan", OH: "Ohio", MD: "Maryland" };
type FactKey = "salonName" | "salonPhone" | "address" | "state" | "hours";
function SalonForm({ s, set, say, t, known, day }: StepProps & { known: boolean; day: (d: string) => string }) {
  const addr = parseAddress(s.address, s.state);
  const addrOk = addressOk(addr);
  const badDay = s.hours.find((h) => h.on && toMin(h.close) <= toMin(h.open));
  // Open = being typed in. A fact with nothing in it (or that needs fixing) is always open.
  const [open, setOpen] = useState<FactKey | null>(null);
  const isOpen = (k: FactKey) => open === k
    || (k === "salonName" && !s.salonName.trim())
    || (k === "address" && !addrOk)
    || (k === "hours" && !!badDay);
  // The address knows the state: keep them in step (a typed "…, NV 89501" sets Nevada).
  useEffect(() => {
    const st = addr.state?.toUpperCase();
    if (addrOk && st && STATES[st] && st !== s.state) set((x) => ({ ...x, state: st }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addrOk, addr.state]);
  const close = () => setOpen(null);
  const input = (k: "salonName" | "salonPhone" | "address", label: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) => (
    <div className="sf-edit" data-testid={`fact-edit-${k}`}>
      <label className="lbl" htmlFor={k}>{label}</label>
      <input className="inp" id={k} value={s[k]} autoFocus={open === k} {...extra}
        onFocus={() => setOpen(k)}
        // Close a beat later: the tap that blurred it may be opening the next line (no jump under the finger).
        onBlur={() => setTimeout(() => setOpen((o) => (o === k ? null : o)), 180)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLInputElement).blur(); }}
        onChange={(e) => set((x) => ({ ...x, [k]: k === "salonPhone" ? fmtPhone(e.target.value) : e.target.value }))} />
    </div>
  );
  const row = (k: FactKey, label: string, value: React.ReactNode, meta?: React.ReactNode) => (
    <ListRow key={k} title={label}
      meta={value || meta ? <>{value ? <span className="sf-val-m">{value}</span> : null}{meta ? <span className="sf-meta">{meta}</span> : null}</> : undefined}
      trail={<><span className="sf-val">{value}</span><span className="sf-chev" aria-hidden="true">›</span></>} onClick={() => setOpen(k)}
      data-testid={`fact-${k}`} aria-label={`${label}: change`} />
  );
  return <>
    {known && <Banner tone="info" title={t("salon.fromInviteT")} data-testid="from-invite">{t("salon.fromInvite")}</Banner>}
    <ListCard className="sf-card">
      {isOpen("salonName") ? input("salonName", t("salon.name"), { autoComplete: "organization" }) : row("salonName", t("salon.name"), s.salonName)}
      {isOpen("salonPhone") || !s.salonPhone.trim()
        ? input("salonPhone", t("salon.phone"), { inputMode: "tel", autoComplete: "tel" })
        : row("salonPhone", t("salon.phone"), s.salonPhone)}
      {isOpen("address") ? <div className="sf-edit">
        {input("address", t("salon.address"), { autoComplete: "street-address" })}
        <div className="hint" data-testid="setup-address-check" style={{ color: s.address.trim() && !addrOk ? "var(--orange-text)" : undefined }}>
          {addrOk ? `✓ ${addr.line1}, ${addr.city}, ${addr.state} ${addr.postal_code}` : t("salon.addressHint")}
        </div>
      </div> : row("address", t("salon.address"), s.address, <span data-testid="setup-address-check">✓ {t("salon.addressOk")}</span>)}
      {open === "state" ? <div className="sf-edit">
        <label className="lbl" htmlFor="st">{t("salon.state")}</label>
        <select className="inp" id="st" value={s.state} autoFocus onBlur={() => setTimeout(() => setOpen((o) => (o === "state" ? null : o)), 180)}
          onChange={(e) => { set((x) => ({ ...x, state: e.target.value })); close(); }}>
          {Object.keys(STATES).map((k) => <option key={k}>{k}</option>)}
        </select>
        <div className="hint">{STATES[s.state]}</div>
      </div> : row("state", t("salon.state"), STATE_NAMES[s.state] ?? s.state, STATES[s.state])}
      {isOpen("hours") ? <div className="sf-edit" data-testid="fact-edit-hours">
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span className="lbl" style={{ flex: 1, margin: 0 }}>{t("salon.hours")}</span>
          <button type="button" className="btn sm" onClick={() => {
            const m = s.hours[0];
            set((x) => ({ ...x, hours: x.hours.map((h) => (h.on ? { ...h, open: m.open, close: m.close } : h)) }));
            say(t("salon.copied", { from: fmtTime(m.open), to: fmtTime(m.close) }));
          }}>{t("salon.copyMon")}</button>
          {!badDay && <button type="button" className="btn sm" onClick={close} data-testid="hours-done">{t("salon.hoursDone")}</button>}
        </div>
        <div className="group" style={{ marginTop: 6 }}>
          {s.hours.map((h, i) => {
            const upd = (v: Partial<typeof h>) => set((x) => ({ ...x, hours: x.hours.map((y, j) => (j === i ? { ...y, ...v } : y)) }));
            const bad = h.on && toMin(h.close) <= toMin(h.open);
            return (
              <div className="row hrow" key={h.day} style={{ padding: "6px 16px", opacity: h.on ? 1 : 0.55 }}>
                <span style={{ width: 40, fontWeight: 500 }}>{day(h.day)}</span>
                <button type="button" className={`sw ${h.on ? "on" : ""}`} role="switch" aria-checked={h.on} aria-label={`${h.day} open`} onClick={() => upd({ on: !h.on })} />
                {h.on ? <>
                  <TimePicker className="tm" label={`${h.day} opens`} value={h.open} bad={bad} onChange={(v) => upd({ open: v })} />
                  <span className="cap">{t("salon.to")}</span>
                  <TimePicker className="tm" label={`${h.day} closes`} value={h.close} min={h.open} bad={bad} onChange={(v) => upd({ close: v })} />
                  {bad ? <span className="hint err" style={{ margin: 0 }}>{t("salon.badDay")}</span> : <span className="cap hl">{fmtHours(h)}</span>}
                </> : <span className="cap">{t("salon.closed")}</span>}
              </div>
            );
          })}
        </div>
        <div className="cap" style={{ marginTop: 6 }}>{t("salon.hoursNote")}</div>
      </div> : row("hours", t("salon.hours"), null, hoursSummary(s.hours, day, t("salon.closed")))}
    </ListCard>
    {!known && <div className="cap">{t("salon.tapToFix")}</div>}
  </>;
}

/* 2. Menu */
const Services: StepView = ({ s, set, say, next, t }) => {
  if (s.svcStage === "reading") return [{ label: "", need: t("menu.readingBtn"), title: t("menu.reading") }, (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "80px 0" }} aria-busy="true">
      <div className="spin" />
      <div className="cap">{t("menu.readingSub")}</div>
    </div>
  )];
  if (s.svcStage === "review") {
    const kept = s.menu.filter((m) => m.on && m.name.trim()).length;
    // Groups the menu already has, in menu order: picked from a list, never typed again (recognition over recall).
    const groups = Array.from(new Set(s.menu.map((m) => m.cat.trim()).filter(Boolean)));
    const look = s.menu.filter((m) => m.on && m.flag).length;
    const upd = (i: number, v: Partial<Service>) => set((p) => ({ ...p, menu: p.menu.map((m, j) => (j === i ? { ...m, ...v } : m)) }));
    const remove = (i: number) => {
      const removed = s.menu[i];
      set((p) => ({ ...p, menu: p.menu.filter((_, j) => j !== i) }));
      say(t("menu.removed", { name: removed.name || t("menu.service") }), () => set((p) => ({ ...p, menu: [...p.menu.slice(0, i), removed, ...p.menu.slice(i)] })));
    };
    const plus = (m: Service, i: number) => (
      <button type="button" className={`plus ${m.priceFrom ? "on" : ""}`} aria-pressed={!!m.priceFrom} aria-label={t("menu.fromLabel", { name: m.name })}
        title={t("menu.fromTip")} onClick={() => upd(i, { priceFrom: !m.priceFrom })}>+</button>
    );
    return [{ label: t("next.team", { n: kept }), need: kept === 0 ? t("need.service") : undefined, onNext: next, title: t("menu.checkTitle") }, <>
      <p className="sset-lead" style={{ margin: 0 }}><b style={{ fontWeight: 500 }}>{look ? t("menu.keptLook", { n: kept, look }) : t("menu.keptOk", { n: kept })}</b><br />{t("menu.checkHelp")}</p>
      {/* Computers + tablets: one table. Phones: one row per service (no table cut off at the side). */}
      <div className="group svc-wide" style={{ overflow: "auto", maxHeight: "55dvh" }}>
        <DataTable<Service> className="dt-flat dt-sm svc-dt" rows={s.menu} rowKey={(m) => m.id ?? `i${s.menu.indexOf(m)}`}
          rowAttrs={(m) => ({ className: m.on ? undefined : "svc-off" })}
          cols={(() => { const at = (m: Service) => s.menu.indexOf(m); return [
            { key: "on", type: "text", cls: "svc-c-on", cell: (m) => <input type="checkbox" checked={m.on} aria-label={t("menu.keep", { name: m.name })} onChange={(e) => upd(at(m), { on: e.target.checked })} style={{ width: 20, height: 20 }} /> },
            { key: "cat", head: t("menu.cat"), type: "text", cls: "cat svc-c-cat", cell: (m) => <GroupPick value={m.cat} groups={groups} t={t} onChange={(cat) => upd(at(m), { cat })} /> },
            { key: "name", head: t("menu.service"), type: "text", cls: "svc-c-name", cell: (m) => <input className="ed" style={{ fontWeight: 500 }} value={m.name} aria-label={t("menu.service")} onChange={(e) => upd(at(m), { name: e.target.value })} /> },
            { key: "min", head: t("menu.min"), cls: "svc-c-min", cell: (m) => <input className={`ed r ${m.flag ? "flag" : ""}`} inputMode="numeric" value={m.minutes} aria-label={t("menu.min")}
              onChange={(e) => upd(at(m), { minutes: Number(e.target.value.replace(/\D/g, "")) || 0, flag: false })} /> },
            { key: "price", head: t("menu.price"), cls: "svc-c-price", cell: (m) => <span style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 4 }}><PriceInput cents={m.priceCents} label={t("menu.price")} onChange={(c) => upd(at(m), { priceCents: c })} />{plus(m, at(m))}</span> },
            { key: "x", type: "action", cell: (m) => <button type="button" className="btn sm act-ic" aria-label={t("menu.remove", { name: m.name })} onClick={() => remove(at(m))}>✕</button> },
          ] as DtCol<Service>[]; })()} />
      </div>
      <div className="group svc-narrow" data-testid="menu-rows">
        {s.menu.map((m, i) => (
          <div className="svc-row" key={m.id ?? i} style={{ opacity: m.on ? 1 : 0.45 }}>
            <input type="checkbox" checked={m.on} aria-label={t("menu.keep", { name: m.name })} onChange={(e) => upd(i, { on: e.target.checked })} />
            <div className="svc-row-b">
              <input className="ed" style={{ fontWeight: 500 }} value={m.name} aria-label={t("menu.service")} onChange={(e) => upd(i, { name: e.target.value })} />
              <div className="svc-row-f">
                <span className="cap svc-cat">{m.cat}</span>
                <label className="svc-num"><input className={`ed r ${m.flag ? "flag" : ""}`} inputMode="numeric" value={m.minutes} aria-label={t("menu.min")}
                  onChange={(e) => upd(i, { minutes: Number(e.target.value.replace(/\D/g, "")) || 0, flag: false })} /><span className="cap">{t("menu.min")}</span></label>
                <label className="svc-num"><span className="cap">$</span><PriceInput cents={m.priceCents} label={t("menu.price")} onChange={(c) => upd(i, { priceCents: c })} /></label>
                {plus(m, i)}
              </div>
            </div>
            <button type="button" className="btn sm act-ic" aria-label={t("menu.remove", { name: m.name })} onClick={() => remove(i)}>✕</button>
          </div>
        ))}
      </div>
      <MenuAdd key="add" groups={groups} set={set} say={say} t={t} />
    </>];
  }
  const ways = [["photo", "wayPhoto"], ["link", "wayLink"], ["tpl", "wayTpl"]] as const;
  const read = async () => {
    if (s.svcWay === "tpl" || !SMS_ON) {
      set((p) => ({ ...p, svcStage: "reading" }));
      setTimeout(() => set((p) => ({ ...p, svcStage: "review" })), 1200);
      return;
    }
    set((p) => ({ ...p, svcStage: "reading" }));
    try {
      const r = await importMenu(s.svcWay === "link" ? { url: s.website.trim() } : pendingPhoto!);
      set((p) => ({ ...p, menu: r.services, svcStage: "review" }));
      say(t("menu.found", { n: r.services.length }) + (r.note ? ` · ${r.note}` : ""));
    } catch (e) {
      set((p) => ({ ...p, svcStage: "choose" }));
      say((e as Error).message);
    }
  };
  const need = SMS_ON && s.svcWay === "link" && !s.website.trim() ? t("need.website")
    : SMS_ON && s.svcWay === "photo" && !pendingPhoto ? t("need.photo") : undefined;
  return [{ label: s.svcWay === "tpl" ? t("menu.useTpl") : t("menu.read"), need, onNext: read, title: t("menu.title") }, <>
    <section className="sset">
      <h2 className="sset-h">{t("menu.howTitle")}</h2>
      <p className="sset-lead">{t("menu.lead")}</p>
      <div className="sset-rows" role="radiogroup" aria-label={t("menu.howTitle")}>
        {ways.map(([k, w]) => (
          <button key={k} type="button" role="radio" className="srow srow-tap sw-way" aria-checked={s.svcWay === k} onClick={() => set((p) => ({ ...p, svcWay: k }))}>
            <span className="srow-t"><span className="srow-l">{t(`menu.${w}`)}</span><span className="srow-d">{t(`menu.${w}Sub`)}</span></span>
            <span className="srow-c"><span className={`sw-radio ${s.svcWay === k ? "on" : ""}`} aria-hidden="true">{s.svcWay === k ? "✓" : ""}</span></span>
          </button>
        ))}
      </div>
    </section>
    {s.svcWay === "link" && <div><label className="lbl" htmlFor="url">{t("menu.website")}</label><input className="inp" id="url" inputMode="url" placeholder="yoursalon.com/services" value={s.website} onChange={(e) => set((p) => ({ ...p, website: e.target.value }))} /></div>}
    {s.svcWay === "photo" && <PhotoPick t={t} onPick={() => set((p) => ({ ...p }))} />}
    {s.svcWay !== "tpl" && (SMS_ON
      ? <div className="cap">{t("menu.readNote")}</div>
      : <div className="demo">{t("menu.demo")}</div>)}
    {s.svcWay === "tpl" && <div className="cap">{t("menu.tplNote")}</div>}
  </>];
};

let pendingPhoto: { image: string; mediaType: string } | null = null;
function PhotoPick({ t, onPick }: { t: T; onPick: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <label className="card pad" style={{ alignItems: "center", border: "1.5px dashed var(--line)", boxShadow: "none", cursor: "pointer" }}>
      <b>{busy ? t("menu.photoBusy") : name ? `✓ ${name}` : t("menu.photoPick")}</b>
      <span className="cap">{name ? t("menu.photoAgain") : t("menu.photoHint")}</span>
      <input type="file" accept="image/*" style={{ display: "none" }} data-testid="menu-photo" onChange={async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        setBusy(true);
        try { pendingPhoto = await shrinkPhoto(f); setName(f.name); } catch { setName(""); pendingPhoto = null; }
        setBusy(false);
        onPick();
      }} />
    </label>
  );
}

/* "+ Add a service" under the menu check + its box. Remembers the last group used, so adding three gel services in a row
   needs no group pick after the first. */
function MenuAdd({ groups, set, say, t }: { groups: string[]; set: (f: (p: SetupState) => SetupState) => void; say: (text: string, undo?: () => void) => void; t: T }) {
  const [adding, setAdding] = useState(false);
  const [lastCat, setLastCat] = useState("");
  return (
    <div className="svc-foot">
      <button className="btn" type="button" data-testid="svc-add" onClick={() => setAdding(true)}>{t("menu.add")}</button>
      <p className="cap">{t("menu.later")}</p>
      {adding && <AddService groups={groups} last={lastCat} t={t} onClose={() => setAdding(false)} onAdd={(svc) => {
        // Goes in with its group (after the group's last row), not at the bottom of the list.
        set((p) => {
          const at = p.menu.map((m) => m.cat).lastIndexOf(svc.cat);
          const menu = at < 0 ? [...p.menu, svc] : [...p.menu.slice(0, at + 1), svc, ...p.menu.slice(at + 1)];
          return { ...p, menu };
        });
        setLastCat(svc.cat);
        setAdding(false);
        say(t("menu.added", { name: svc.name, cat: svc.cat }), () => set((p) => ({ ...p, menu: p.menu.filter((m) => m.id !== svc.id) })));
      }} />}
    </div>
  );
}

/* Group: a list of the groups the menu already has + "New group…" (then a text box). */
function GroupPick({ value, groups, onChange, t, id, cls = "ed" }: { value: string; groups: string[]; onChange: (g: string) => void; t: T; id?: string; cls?: string }) {
  const [typing, setTyping] = useState(false);
  const list = groups.includes(value) || !value ? groups : [value, ...groups];
  if (typing) return <input className={cls} id={id} autoFocus value={value} placeholder="" aria-label={t("menu.newGroup")}
    onChange={(e) => onChange(e.target.value)} onBlur={() => { if (!value.trim()) setTyping(false); }} />;
  return (
    <select className={cls === "ed" ? "sel svc-sel" : "inp"} id={id} value={value} aria-label={t("menu.cat")}
      onChange={(e) => { if (e.target.value === "\u0000new") { onChange(""); setTyping(true); } else onChange(e.target.value); }}>
      {list.map((g) => <option key={g} value={g}>{g}</option>)}
      <option value={"\u0000new"}>{t("menu.newGroupOpt")}</option>
    </select>
  );
}

/* Add a service = small box (kit Dialog, like Settings → Service menu): group picked from the list (defaults to the last
   one used), name, minutes as chips (15 · 30 · 45 · 60 · 90) or typed, price. The button says what's missing. */
function AddService({ groups, last, t, onClose, onAdd }: { groups: string[]; last: string; t: T; onClose: () => void; onAdd: (s: Service) => void }) {
  const [cat, setCat] = useState(last && groups.includes(last) ? last : groups[groups.length - 1] ?? "");
  const [name, setName] = useState("");
  const [min, setMin] = useState(30);
  const [price, setPrice] = useState("");
  const cents = Math.round(parseFloat(price || "0") * 100);
  const need = !cat.trim() ? t("menu.needGroup") : !name.trim() ? t("menu.needName") : !price.trim() ? t("menu.needPrice") : undefined;
  const add = () => { if (!need) onAdd({ id: crypto.randomUUID(), cat: cat.trim(), name: name.trim(), minutes: min || 15, priceCents: Number.isFinite(cents) ? cents : 0, on: true }); };
  return (
    <Dialog title={t("menu.addTitle")} onClose={onClose} testId="svc-add-box" footer={<>
      <button type="button" className="btn" onClick={onClose}>{t("team.cancel")}</button>
      <button type="button" className="btn primary" data-testid="svc-add-save" disabled={!!need} onClick={add}>{need ?? t("menu.addName", { name: name.trim() })}</button>
    </>}>
      <form className="svc-form" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div><label className="lbl" htmlFor="sg">{t("menu.cat")}</label><GroupPick id="sg" cls="inp" value={cat} groups={groups} t={t} onChange={setCat} /></div>
        <div><label className="lbl" htmlFor="sn">{t("menu.service")}</label><input className="inp" id="sn" autoFocus autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="svc-form-2">
          <div>
            <span className="lbl" id="sm">{t("menu.minLong")}</span>
            <div className="chips" role="radiogroup" aria-labelledby="sm">
              {[15, 30, 45, 60, 90].map((m) => <button key={m} type="button" role="radio" aria-checked={min === m} className={`chip ${min === m ? "on" : ""}`} onClick={() => setMin(m)}>{m}</button>)}
            </div>
          </div>
          <div><label className="lbl" htmlFor="sp">{t("menu.price")}</label>
            <div className="svc-money"><span aria-hidden="true">$</span><input className="inp" id="sp" inputMode="decimal" autoComplete="off" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} /></div>
          </div>
        </div>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

function PriceInput({ cents, label, onChange }: { cents: number; label: string; onChange: (c: number) => void }) {
  const [txt, setTxt] = useState((cents / 100).toString());
  useEffect(() => setTxt((cents / 100).toString()), [cents]);
  return <input className="ed r" inputMode="decimal" aria-label={label} value={txt}
    onChange={(e) => setTxt(e.target.value.replace(/[^\d.]/g, ""))}
    onBlur={() => { const c = Math.round(parseFloat(txt || "0") * 100); onChange(Number.isFinite(c) ? c : 0); }} />;
}

/* 3. Team = the same "+ Add member" + small box as Settings → Team (one home per setting, DESIGN.md R + T20:
   the empty state has its button). One main button sends every invite and finishes setup. */
const StaffStep: StepView = ({ s, set, say, go, t }) => {
  const n = s.staff.filter((p) => p.status !== "You").length;
  return [{ label: n ? t("next.invite", { n }) : t("next.later"), onNext: () => go(DONE), title: t("team.title") }, <TeamBody key="b" s={s} set={set} say={say} t={t} />];
};

const last4 = (phone: string) => phone.replace(/\D/g, "").slice(-4);

function TeamBody({ s, set, say, t }: Pick<StepProps, "s" | "set" | "say" | "t">) {
  const blank: NewStaff = { name: "", phone: "", role: "Tech", pay: "Commission 60%" };
  // null = closed · "add" = new person · an id = that person
  const [edit, setEdit] = useState<string | null>(null);
  const [n, setN] = useState<NewStaff>(blank);
  const [tried, setTried] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = (code: string, name: string, role: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    if (SMS_ON) return `${origin}/join/${code}`; // invite details come from the database
    return `${origin}/join/${code}?n=${encodeURIComponent(name)}&r=${encodeURIComponent(role)}&s=${encodeURIComponent(s.salonName || t("yourSalon"))}&o=${encodeURIComponent((s.ownerName || "the owner").split(" ")[0])}`;
  };
  const editing = edit && edit !== "add" ? s.staff.find((p) => p.id === edit) : undefined;
  const openAdd = () => { setEdit("add"); setN(blank); setTried(false); };
  const open = (p: (typeof s.staff)[number]) => {
    setEdit(p.id ?? null); setCopied(false); setTried(false);
    setN({ name: p.name, phone: p.phone, role: p.role === "Owner" ? "Tech" : p.role, pay: p.pay ?? "Commission 60%" });
  };
  const close = () => setEdit(null);
  const noName = !n.name.trim(), noPhone = !phoneOk(n.phone);
  const dupe = s.staff.some((p) => p.id !== editing?.id && p.phone.replace(/\D/g, "") === n.phone.replace(/\D/g, ""));
  const save = () => {
    setTried(true);
    if (noName || noPhone) return;
    if (dupe) return say(t("team.dupe"));
    if (edit === "add") {
      const added = { id: crypto.randomUUID(), name: n.name.trim(), phone: n.phone, role: n.role, pay: n.pay, status: "Invited" as const, inviteCode: newInviteCode() };
      set((p) => ({ ...p, staff: [...p.staff, added] }));
    } else {
      set((p) => ({ ...p, staff: p.staff.map((x) => (x.id === edit ? { ...x, name: n.name.trim(), phone: n.phone, role: n.role, pay: n.pay } : x)) }));
    }
    close();
  };
  const remove = () => {
    if (!editing) return;
    const before = s.staff;
    set((x) => ({ ...x, staff: x.staff.filter((y) => y.id !== editing.id) }));
    say(t("team.removed", { name: editing.name }), () => set((x) => ({ ...x, staff: before })));
    close();
  };
  const people = s.staff.filter((p) => p.status !== "You");
  const me = s.staff.find((p) => p.status === "You");
  const roleWord = (r: string) => t(`role.${r === "Front desk" ? "desk" : r === "Manager" ? "manager" : "tech"}`);
  return <>
    <section className="sset">
      <p className="sset-lead" style={{ marginTop: 0 }}>{t("team.lead")}</p>
      <div className="sset-rows">
        {me && <div className="srow"><span className="av" aria-hidden="true">{initials(me.name || "Me")}</span>
          <span className="srow-t"><span className="srow-l">{t("team.you", { name: me.name })}</span><span className="srow-d">{t("role.owner")}</span></span></div>}
        {people.map((p) => (
          <button key={p.id} type="button" className="srow srow-tap" data-testid="team-chip" aria-label={t("team.edit", { name: p.name })} onClick={() => open(p)}>
            <span className="av" aria-hidden="true">{initials(p.name)}</span>
            <span className="srow-t"><span className="srow-l">{p.name}</span><span className="srow-d">{roleWord(p.role)} · ••{last4(p.phone)}</span></span>
            <span className="srow-c"><span className="srow-v">{t("team.ready")}</span><span className="srow-chev" aria-hidden="true">›</span></span>
          </button>
        ))}
      </div>
      {people.length
        ? <div style={{ marginTop: 12 }}><button type="button" className="btn" data-testid="team-add" onClick={openAdd}>{t("team.addMember")}</button></div>
        : <div className="sw-empty"><p>{t("team.empty")}</p><button type="button" className="btn" data-testid="team-add" onClick={openAdd}>{t("team.addMember")}</button></div>}
    </section>
    {SMS_ON ? <p className="sset-lead">{t("team.textNote")}</p> : <div className="demo">{t("team.demo")}</div>}
    {edit && (
      <Dialog title={editing ? t("team.editTitle", { name: editing.name }) : t("team.addMember").replace(/^\+\s*/, "")} onClose={close} testId="team-edit" footer={<>
        {editing ? <button type="button" className="btn" style={{ color: "var(--red-text)" }} onClick={remove}>{t("team.remove")}</button>
          : <button type="button" className="btn" onClick={close}>{t("team.cancel")}</button>}
        <span className="sp" style={{ flex: 1 }} />
        <button type="button" className="btn primary" data-testid="team-save" onClick={save}>
          {editing ? t("team.save") : n.name.trim() ? t("team.addName", { name: n.name.trim().split(" ")[0] }) : t("team.add")}
        </button>
      </>}>
        <form style={{ display: "flex", flexDirection: "column", gap: 14 }} onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div><label className="lbl" htmlFor="en">{t("team.name")}</label><input className={`inp ${tried && noName ? "err" : ""}`} id="en" autoFocus autoComplete="off" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /></div>
          <div><label className="lbl" htmlFor="ep">{t("team.mobile")}</label><input className={`inp ${tried && noPhone ? "err" : ""}`} id="ep" inputMode="tel" autoComplete="off" value={n.phone} onChange={(e) => setN({ ...n, phone: fmtPhone(e.target.value) })} /></div>
          {tried && (noName || noPhone) && <div className="hint err" role="alert">{noName ? t("team.needName") : t("team.needPhone")}</div>}
          <div><span className="lbl">{t("team.role")}</span>
            <Segmented label={t("team.role")} value={n.role} onChange={(r) => setN({ ...n, role: r })}
              options={[{ value: "Tech", label: t("role.tech") }, { value: "Front desk", label: t("role.desk") }, { value: "Manager", label: t("role.manager") }]} />
          </div>
          <div><span className="lbl">{t("team.pay")}</span><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(["Commission 60%", "Hourly $16", "Booth rent"] as PayType[]).map((p) => <button key={p} type="button" className={`chip ${n.pay === p ? "on" : ""}`} aria-pressed={n.pay === p} onClick={() => setN({ ...n, pay: p })}>{p}</button>)}
          </div></div>
          <button type="submit" hidden />
          {editing?.inviteCode && <div><button type="button" className="btn sm" onClick={async () => {
            const url = link(editing.inviteCode!, editing.name, editing.role);
            try { await navigator.clipboard.writeText(url); setCopied(true); } catch { window.prompt(t("team.copy"), url); }
          }}>{copied ? t("team.copied") : t("team.copy")}</button> <span className="cap">{t("team.linkNote")}</span></div>}
        </form>
      </Dialog>
    )}
  </>;
}

const STEP_VIEWS: StepView[] = [SalonInfo, Services, StaffStep];

/* ---------- set up: the salon is open; what's left lives in Settings (one home per setting) ---------- */

function SetUp({ s }: { s: SetupState }) {
  const t = useTranslations("setup");
  const services = s.menu.filter((m) => m.on).length;
  const invited = s.staff.filter((p) => p.status !== "You").length;
  return (
    <main className="setup-done">
      <div className="setup-done-in in">
        <div className="okmark lg glow" aria-hidden>✓</div>
        <h1 className="h1" data-testid="setup-done">{t("done.title", { salon: s.salonName || t("yourSalon") })}</h1>
        <p className="cap lead">{t("done.facts", { services, invited })}</p>
        <Link className="btn primary" href={SMS_ON ? "/today" : "/"} data-testid="setup-open" onClick={() => queueSave(s)}>{t("done.open")}</Link>
        <SetupChecklist facts={factsFromSetup(services, invited)} noNext />
      </div>
    </main>
  );
}
