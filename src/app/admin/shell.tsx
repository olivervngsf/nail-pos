"use client";
// Founder Admin shell (Oliver, Elang): gate (platform admins only), data (admin_health, cached on the device), left menu.
// Design: Founder Admin Variations board https://claude.ai/artifact/WpMg52SxZ9Hzz577hUtSeg (B = Home, A = Salons).
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SMS_ON, isSignedIn, myEmail, myMemberships, rpc, signOut } from "@/lib/auth";
import { afterSecondStep } from "@/lib/mfa";
import { getSupabase } from "@/lib/supabase/client";
import { openAlerts, sampleOverview, type Mood, type Overview } from "@/lib/admin/health";
import { Button, OfflineBanner, Toast, TopBar, Page, type PageWidth } from "@/components/kit";
import { AdminFind, FindButton, useAdminFind } from "./AdminFind";
import { useTranslations } from "next-intl";
import { IC, LangAndSize, PmRow, SUPPORT_MAIL } from "@/components/ProfileMenu";

const CACHE = "nailpos.admin";
type Gate = "loading" | "no" | "live" | "demo";

export type Admin = {
  gate: Gate; data: Overview | null; err: string; hasSalon: boolean; savedAt: string | null;
  reload: () => Promise<void>; handle: (salonId: string, kind: string) => Promise<void>; say: (t: string) => void; toast: string;
  /** Test version only: a check-in kept on the screen (real ones go through admin_checkin). */
  checkin: (salonId: string, c: { mood: Mood; note: string; need: string; due: string | null; who: string }) => void;
};

export function useAdmin(): Admin {
  const router = useRouter();
  const [gate, setGate] = useState<Gate>("loading");
  const [data, setData] = useState<Overview | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [hasSalon, setHasSalon] = useState(false);
  const [toast, setToast] = useState("");
  const say = useCallback((t: string) => { setToast(t); }, []);

  const reload = useCallback(async () => {
    try {
      const o = await rpc<Overview>("admin_health");
      setData(o); setSavedAt(null); setErr("");
      try { localStorage.setItem(CACHE, JSON.stringify({ at: new Date().toISOString(), o })); } catch { /* private mode */ }
    } catch (e) {
      let cached: { at: string; o: Overview } | null = null;
      try { cached = JSON.parse(localStorage.getItem(CACHE) ?? "null"); } catch { /* ignore */ }
      if (cached) { setData(cached.o); setSavedAt(cached.at); } else setErr((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!getSupabase() || !SMS_ON) { setGate("demo"); setData(sampleOverview()); return; }
    void (async () => {
      if (!(await isSignedIn())) return router.replace("/login?next=/admin");
      await afterSecondStep();   // 2-step on: the code box covers the page; ask "admin?" only after the code
      if (!(await isSignedIn())) return router.replace("/login?next=/admin");
      let admin: boolean;
      try { admin = Boolean(await rpc<boolean>("is_platform_admin")); }
      catch {
        // Can't reach the server (offline): signed in + saved overview from an earlier admin visit → show that.
        let cached: { at: string; o: Overview } | null = null;
        try { cached = JSON.parse(localStorage.getItem(CACHE) ?? "null"); } catch { /* ignore */ }
        if (cached) { setData(cached.o); setSavedAt(cached.at); setGate("live"); } else setGate("no");
        return;
      }
      if (!admin) { setGate("no"); try { localStorage.removeItem(CACHE); } catch { /* ignore */ } return; }
      setHasSalon((await myMemberships().catch(() => [])).some((m) => !m.support_until));   // support windows open from Support
      setGate("live");
      await reload();
    })();
  }, [router, reload]);

  // Stay up to date: a salon linking Stripe (or a device going off) shows without a page reload.
  // Fresh facts every minute while the tab is showing, and at once when the admin comes back to the tab.
  useEffect(() => {
    if (gate !== "live") return;
    const fresh = () => { if (document.visibilityState === "visible") void reload(); };
    const t = setInterval(fresh, 60_000);
    document.addEventListener("visibilitychange", fresh);
    window.addEventListener("focus", fresh);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", fresh); window.removeEventListener("focus", fresh); };
  }, [gate, reload]);

  const handle = useCallback(async (salonId: string, kind: string) => {
    if (gate === "demo") {
      setData((d) => d && { ...d, handled: [...d.handled, { salon_id: salonId, kind, at: new Date().toISOString(), by: d.me }] });
      return say("Handled");
    }
    try { await rpc("admin_handle", { p_salon: salonId, p_kind: kind }); say("Handled · logged"); await reload(); }
    catch (e) { say((e as Error).message); }
  }, [gate, reload, say]);

  const checkin = useCallback<Admin["checkin"]>((salonId, c) => {
    setData((d) => d && { ...d, salons: d.salons.map((x) => (x.salon_id !== salonId ? x : {
      ...x, checkin_at: new Date().toISOString(), checkin_by: d.me, checkin_mood: c.mood, checkin_note: c.note,
      ...(c.need ? { need: c.need, need_due: c.due, need_who: c.who } : {}),
    })) });
    say("Check-in saved");
  }, [say]);

  return { gate, data, err, hasSalon, savedAt, reload, handle, say, toast, checkin };
}

const ICONS = {
  home: <><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 21a2 2 0 0 0 4 0" /></>,
  salons: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  system: <><rect x="4" y="5" width="16" height="11" rx="2" /><path d="M9 20h6M12 16v4M7.5 11l2-2 2 2.5 2.5-3.5 2.5 3" /></>,
  speed: <><path d="M4 16a8 8 0 1 1 16 0" /><path d="M12 16l4-5" /><circle cx="12" cy="16" r="1.2" /></>,
  waitlist: <><rect x="4" y="6" width="16" height="12" rx="2" /><path d="M4 8l8 5 8-5" /></>,
  support: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" /><path d="M6.3 6.3l3.2 3.2M14.5 14.5l3.2 3.2M17.7 6.3l-3.2 3.2M9.5 14.5l-3.2 3.2" /></>,
};
const TABS = [{ key: "home", label: "Home", href: "/admin" }, { key: "salons", label: "Salons", href: "/admin/salons" },
  { key: "support", label: "Support", href: "/admin/support" },
  { key: "waitlist", label: "Waitlist", href: "/admin/waitlist" },
  { key: "speed", label: "Speed", href: "/admin/speed" },
  { key: "system", label: "System", href: "/admin/system" }] as const;
export type Tab = (typeof TABS)[number]["key"] | "profile";

// Page width (DESIGN.md L1): admin pages read down (contained) except the Salons table (full).
export function AdminShell({ tab, admin, title, actions, width = "contained", children }: { tab: Tab; admin: Admin; title: string; actions?: ReactNode; width?: PageWidth; children: ReactNode }) {
  const router = useRouter();
  const open = admin.data ? openAlerts(admin.data).length : 0;
  const [finding, setFinding] = useAdminFind();
  const out = async () => { try { localStorage.removeItem(CACHE); } catch { /* ignore */ } await signOut(); router.replace("/login"); };

  if (admin.gate === "loading") return <div className="app" aria-busy="true" />;
  if (admin.gate === "no") return (
    <main style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div className="card pad" style={{ maxWidth: 420, width: "100%", padding: 28, gap: 12 }}>
        <h1 className="h2">Admins only</h1>
        <p className="cap">This page is for the PolishOS team. Sign in with an admin phone.</p>
        <Button onClick={() => void out()}>Sign in as someone else</Button>
      </div>
    </main>
  );
  return (
    <div className="app ad-app">
      <nav className="rail" aria-label="Admin menu">
        <div className="logo">P</div>
        {TABS.map((t) => (
          <Link key={t.key} href={t.href} className={t.key === tab ? "on" : ""} aria-current={t.key === tab ? "page" : undefined} style={{ position: "relative" }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[t.key]}</svg>
            {t.label}
            {t.key === "home" && open > 0 && <span className="ad-badge" aria-label={`${open} open alerts`}>{open}</span>}
          </Link>
        ))}
        <div style={{ flex: 1 }} />
        <AdminAccount admin={admin} onOut={() => void out()} />
      </nav>
      <div className="col">
        <TopBar bell={false} title={<span className="ad-title">
          <span className="ad-tabs">{TABS.map((t) => <Link key={t.key} href={t.href} className={`chip${t.key === tab ? " on" : ""}`}>{t.label}{t.key === "home" && open ? ` · ${open}` : ""}</Link>)}</span>
          <span className="ad-wide">{title}</span>
        </span>}>
          <FindButton />
          {actions}
          <span className="ad-acct-top"><AdminAccount admin={admin} onOut={() => void out()} below /></span>
        </TopBar>
        <OfflineBanner />
        <Page width={width} className="ad-main">
          {admin.gate === "demo" && <div className="demo">Test version: sample salons. Real data shows when you sign in as an admin (text codes on).</div>}
          {admin.savedAt && <div className="demo">Offline: showing what this device saved at {new Date(admin.savedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.</div>}
          {admin.err && <div className="hint err" role="alert">{admin.err}</div>}
          {children}
          <p className="cap">Health only: totals per salon. No client names, phones or staff pay. Support access needs the owner’s OK (24h, logged).</p>
        </Page>
      </div>
      {finding && admin.data && <AdminFind salons={admin.data.salons} onClose={() => setFinding(false)} />}
      {admin.toast && <Toast onDone={() => admin.say("")}>{admin.toast}</Toast>}
    </div>
  );
}

/** Bottom-left profile (same place as every other role, Oliver Nov 20), built from the SAME pieces as the desk pop-up
 *  (ProfileMenu: PmRow, Language / Text size side menus; Oliver Dec 18: "use our component"): who you are on top,
 *  My profile, Open Today, Settings (no salon = System), Activity log + What's new (salon pages, so only with a salon),
 *  Language, Text size, Get help, Sign out.
 *  On phones the menu sits in the top bar (the admin has tabs instead of a left menu). */
function AdminAccount({ admin, onOut, below }: { admin: Admin; onOut: () => void; below?: boolean }) {
  const t = useTranslations("account");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) { setSub(null); return; }
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (sub ? setSub(null) : setOpen(false));
    window.addEventListener("pointerdown", close); window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("pointerdown", close); window.removeEventListener("keydown", esc); };
  }, [open, sub]);
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => { if (open && admin.gate === "live") void myEmail().then(setEmail).catch(() => {}); }, [open, admin.gate]);
  const name = admin.data?.me || "Admin";
  const ini = name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "A";
  const go = (href: string) => { setOpen(false); router.push(href); };
  const noSub = () => setSub(null);
  return (
    <div className="rail-acct" ref={box}>
      <button type="button" className="rail-acct-btn" aria-haspopup="menu" aria-expanded={open} aria-label={t("menu")} data-testid="admin-account" onClick={() => setOpen((o) => !o)}>
        <span className="av" aria-hidden>{ini}</span>
      </button>
      {open && (
        <div className={`rail-pop pm${below ? " is-below" : ""}`} role="menu" aria-label={t("menu")} data-testid="admin-pop">
          <div className="pm-h" data-testid="pm-email">{email || `${name} · PolishOS admin`}</div>
          <PmRow icon={IC.user} label={t("profile")} onHover={noSub} onClick={() => go(admin.hasSalon ? "/me" : "/admin/profile")} testid="go-me" />
          {admin.hasSalon && <PmRow icon={IC.home} label={t("openToday")} right={t("yourSalon")} onHover={noSub} onClick={() => go("/today")} testid="go-today" />}
          <PmRow icon={IC.gear} label={t("settings")} right={admin.hasSalon ? undefined : "System"} onHover={noSub} onClick={() => go(admin.hasSalon ? "/settings" : "/admin/system")} testid="go-settings" />
          {admin.hasSalon && <PmRow icon={IC.log} label={t("activity")} onHover={noSub} onClick={() => go("/settings/activity")} testid="go-activity" />}
          {admin.hasSalon && <PmRow icon={IC.news} label={t("whatsNew")} onHover={noSub} onClick={() => go("/settings/whats-new")} testid="pm-news" />}
          <div className="pm-sep" />
          <LangAndSize sub={sub} setSub={setSub} />
          <PmRow icon={IC.help} label={t("help")} href={SUPPORT_MAIL} onHover={noSub} testid="pm-help" />
          <div className="pm-sep" />
          {admin.gate === "live"
            ? <PmRow icon={IC.out} label={t("signOut")} onHover={noSub} onClick={onOut} testid="sign-out" />
            : <p className="pm-note">Test version: no sign-in.</p>}
        </div>
      )}
    </div>
  );
}
