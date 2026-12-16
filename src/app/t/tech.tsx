"use client";
// Tech app (M13): who I am on this phone + the shell every tab shares (top bar, bottom tabs Home · Calendar ·
// Earnings · Me; Book lives in the calendar since PR 3). A tech only ever sees their own clients and money: bookings come from `my_appts`, money from `my_earnings`.
import { useSyncWeekStart } from "@/lib/useWeekStart";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { SMS_ON, isSignedIn, myMemberships, myPhoneLast4, signOut, type Membership } from "@/lib/auth";
import { IC, LangRow, PmRow, SizeRow, SUPPORT_MAIL, useMyTime } from "@/components/ProfileMenu";
import { useLang } from "@/components/AppProviders";
import { NavIcon, PhoneBar, SyncPill } from "@/components/kit";
import { useFeed } from "@/lib/feed";
import { DEMO_DESK } from "@/lib/desk";
import { setLive } from "@/lib/checkout/store";
import { can, useRolePerms } from "@/lib/roles";

export type TechMe = { salonId: string; salonName: string; id: string; name: string; role: Membership["role"]; live: boolean; language?: string };

/** Who is on this phone, kept between tabs so a tab opens at once (Dec 16, Oliver: "going between pages took like
 *  3 seconds"). Memory first (every tab after the first), then the device copy; the sign-in check runs quietly behind
 *  and at most once a minute, never in the way of the screen. */
const ME_KEY = "nailpos.techMe";
const ME_FRESH_MS = 60_000;
let memMe: TechMe | null = null;
let checkedAt = 0;
let checking: Promise<{ me?: TechMe; go?: string }> | null = null;
const readMe = (): TechMe | null => { try { const r = localStorage.getItem(ME_KEY); return r ? (JSON.parse(r) as TechMe) : null; } catch { return null; } };
const keepMe = (m: TechMe) => { memMe = m; try { localStorage.setItem(ME_KEY, JSON.stringify(m)); } catch { /* storage blocked */ } };
/** Forget the copy (sign out). */
export function forgetTechMe() { memMe = null; checkedAt = 0; try { localStorage.removeItem(ME_KEY); } catch { /* blocked */ } }

function checkMe(): Promise<{ me?: TechMe; go?: string }> {
  checking ??= (async () => {
    try {
      if (!(await isSignedIn())) return { go: "/login" };
      const list = await myMemberships();
      const m = list.find((x) => x.role === "tech") ?? list[0];
      if (!m) return { go: "/setup" };
      const v: TechMe = { salonId: m.salon_id, salonName: m.salon_name, id: m.membership_id, name: m.display_name, role: m.role, live: true, language: m.language ?? undefined };
      keepMe(v); checkedAt = Date.now();
      return { me: v };
    } finally { checking = null; }
  })();
  return checking;
}

/** The signed-in person on this phone (the tech membership first). Test copy = Kim at the sample salon. */
export function useTechMe(opts?: { quiet?: boolean }) {
  const quiet = !!opts?.quiet; // quiet = the always-on alerts: never sends anyone to sign in, never changes the language
  const router = useRouter();
  const { lang, setLang } = useLang();
  // Memory copy only here (empty on the first page load, so the server HTML still matches).
  const [me, setMe] = useState<TechMe | null>(() => (SMS_ON && memMe && readMe() ? memMe : null));
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!SMS_ON) {
      setLive(false);
      const k = DEMO_DESK.staff[0];
      setMe({ salonId: DEMO_DESK.salonId, salonName: DEMO_DESK.salonName, id: k.id, name: k.name, role: "tech", live: false });
      return;
    }
    const saved = readMe() ? (memMe ?? readMe()) : null;
    if (saved) { memMe = saved; setLive(true); setMe((x) => x ?? saved); }
    if (saved && Date.now() - checkedAt < ME_FRESH_MS) return; // checked a moment ago on another tab
    let off = false;
    void checkMe().then((r) => {
      if (off) return;
      if (r.go) { if (r.go === "/login") forgetTechMe(); if (!quiet) router.replace(r.go); return; }
      if (!r.me) return;
      setLive(true);
      if (!quiet && r.me.language && r.me.language !== lang) setLang(r.me.language as typeof lang);
      setMe((x) => (x && JSON.stringify(x) === JSON.stringify(r.me) ? x : r.me!));
    }).catch((e) => { if (!off && !saved) setErr((e as Error).message); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);
  useSyncWeekStart(me?.salonId, !!me?.live);
  return { me, err };
}

const TABS = [
  { href: "/t", key: "home", icon: "today" },
  { href: "/t/schedule", key: "schedule", icon: "calendar" },
  { href: "/t/activity", key: "activity", icon: "activity" },
  { href: "/t/clients", key: "clients", icon: "clients" },
  { href: "/t/earnings", key: "earnings", icon: "closeday" },
  { href: "/t/me", key: "me", icon: "me" },
] as const;

/** Clients tab on a tech's phone: OFF until the owner turns it on in Settings → Roles (Oliver, Dec 15).
 *  The booking panel still finds the tech's own clients either way. */
export function useTechClientsOn(me: Pick<TechMe, "salonId" | "id" | "role" | "live"> | null | undefined) {
  const perms = useRolePerms(me?.salonId, !me?.live);
  return !!me && can(perms, me.role, "tech.clients", me.id);
}

/** Bottom tabs (links, so the phone's back button works). */
export function TechTabs({ me, dock }: { me?: Pick<TechMe, "salonId" | "id" | "role" | "live"> | null; dock?: boolean }) {
  const t = useTranslations("tech");
  const path = usePathname();
  const clientsOn = useTechClientsOn(me);
  const feed = useFeed(me?.salonId, true);
  return (
    <nav className={`ptabs${dock ? " tk-dock" : ""}`} aria-label={t("menu")} data-testid={dock ? "tech-dock" : undefined}>
      {TABS.filter((x) => x.key !== "clients" || clientsOn).map((x) => {
        // Booking steps belong to the calendar (the Book tab is gone, PR 3).
        const on = x.href === "/t" ? path === "/t" : path.startsWith(x.href) || (x.key === "schedule" && path.startsWith("/t/book"));
        return (
          <Link key={x.key} href={x.href} onClick={tabTap} className={`ptab${on ? " on" : ""}`} aria-current={on ? "page" : undefined} data-testid={`tab-${x.key}`}>
            <NavIcon name={x.icon} />
            {t(`tab_${x.key}`)}
            {x.key === "activity" && feed.unread > 0 && <span className="rail-badge" data-testid="activity-badge">{feed.unread > 9 ? "9+" : feed.unread}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

/** Pages that keep the one tab bar on screen (every /t page but the ticket slip + PIN link). */
export const dockOn = (path: string) => path.startsWith("/t") && !path.startsWith("/t/ticket") && !path.startsWith("/t/pin");

/** One tab bar for every tech tab (Dec 16, Oliver: "tabs still slow"): lives in the /t layout, so a tab tap never
 *  rebuilds it (no fresh role / feed / time asks each tap). Pages leave room for it with `TabsSpace`. */
export function TechDock() {
  const path = usePathname();
  const { me } = useTechMe({ quiet: true });
  if (!dockOn(path)) return null;
  return <TechTabs me={me} dock />;
}

/** Room at the bottom of a page for the tab bar in the layout. */
export function TabsSpace() { return <div className="tk-dock-space" aria-hidden="true" />; }

/** A tab tap = the page shows at once: no fade-up / list settle for the next moment (cleared once it shows). */
let tabNavTimer: ReturnType<typeof setTimeout> | undefined;
function tabTap() {
  tabStart = performance.now();
  document.documentElement.dataset.tabnav = "1";
  clearTimeout(tabNavTimer);
  tabNavTimer = setTimeout(() => { delete document.documentElement.dataset.tabnav; }, 1500);
}

/** Speed check (Dec 16): ms from a tab tap to its page showing, kept in `window.__tabMs` (last 20) + the console. */
let tabStart = 0;
function useTabTiming(shown: boolean) {
  const path = usePathname();
  useEffect(() => {
    if (!shown || !tabStart) return;
    const ms = Math.round(performance.now() - tabStart);
    tabStart = 0;
    const w = window as unknown as { __tabMs?: { to: string; ms: number }[] };
    (w.__tabMs ??= []).push({ to: path, ms });
    if (w.__tabMs.length > 20) w.__tabMs.shift();
    console.info(`[tab] ${path} ${ms} ms`);
  }, [shown, path]);
}

/** One tab's page: top bar, body, tabs. */
export function TechShell({ title, me, err, action, children }: { title: string; me: TechMe | null; err?: string; action?: ReactNode; children: ReactNode }) {
  useTabTiming(!!me);
  return (
    <div className="phone tk-phone">
      <PhoneBar title={title} left={me ? <TechSheet me={me} /> : null} right={<span className="tk-bar-r"><SyncPill />{action}</span>} />
      {err ? <div className="pbody"><p className="hint err">{err}</p></div>
        : !me ? <div className="pbody" aria-busy="true" />
        : <div className="pbody in">{!me.live && <TestNote />}{children}</div>}
      <TabsSpace />
    </div>
  );
}

function TestNote() {
  const t = useTranslations("tech");
  return <div className="demo">{t("demo")}</div>;
}

const initial = (n: string) => n.trim()[0]?.toUpperCase() ?? "?";

/** Profile sheet on the tech's own phone (board Profile pop-up C): tap your face (top left) → sheet from the bottom.
 *  Own things only: profile, time, earnings, PIN, language, text size, help, sign out. Techs never see salon settings. */
export function TechSheet({ me }: { me: TechMe }) {
  const t = useTranslations("account");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<string | null>(null);
  const [last4, setLast4] = useState<string | null>(null);
  useEffect(() => { if (open) void myPhoneLast4().then(setLast4).catch(() => {}); else setSub(null); }, [open]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  const time = useMyTime(me.live ? me.salonId : undefined, me.live ? me.id : undefined, 285);
  const go = (href: string) => { setOpen(false); router.push(href); };
  return (
    <>
      <button type="button" className="tk-me-btn" aria-label={t("menu")} aria-haspopup="dialog" aria-expanded={open} data-testid="tech-me" onClick={() => setOpen(true)}>
        <span className="av tk-av" aria-hidden>{initial(me.name)}</span>
      </button>
      {open && createPortal(
        <>
          <div className="pm-scrim" onClick={() => setOpen(false)} aria-hidden />
          <div className="pm-sheet" role="dialog" aria-modal="true" aria-label={t("menu")} data-testid="tech-sheet">
            <div className="pm-grab" aria-hidden />
            <div className="pm-who">
              <span className="av tk-av lg" aria-hidden>{initial(me.name)}</span>
              <span style={{ flex: 1, minWidth: 0 }}><b className="ell">{me.name}</b>
                <span className="cap ell">{[t(`role.${me.role}`), me.salonName, last4 ? `••${last4}` : ""].filter(Boolean).join(" · ")}</span></span>
            </div>
            <div className="pm" role="menu">
              <PmRow icon={IC.user} label={t("profile")} onClick={() => go("/t/me")} testid="sheet-me" />
              <PmRow icon={IC.clock} label={t("myTime")} right={time ? t("today", { time }) : ""} onClick={() => go(`/t/clock?s=${me.salonId}`)} testid="sheet-time" />
              <PmRow icon={IC.money} label={t("earnings")} onClick={() => go("/t/earnings")} testid="sheet-earnings" />
              <PmRow icon={"M12 3a6 6 0 00-6 6v4l-2 3h16l-2-3V9a6 6 0 00-6-6zM10 19a2 2 0 004 0"} label={t("myAlerts")} onClick={() => go("/me/alerts")} testid="sheet-alerts" />
              <PmRow icon={IC.lock} label={t("changePin")} onClick={() => go(`/t/pin?s=${me.salonId}`)} testid="sheet-pin" />
              <LangRow sub={sub} setSub={setSub} inline long />
              <SizeRow sub={sub} setSub={setSub} inline />
              <PmRow icon={IC.help} label={t("help")} href={SUPPORT_MAIL} />
              <div className="pm-sep" />
              <PmRow icon={IC.out} label={t("signOut")} onClick={async () => { setOpen(false); forgetTechMe(); await signOut(); router.replace("/login"); }} testid="sheet-out" />
            </div>
          </div>
        </>, document.body,
      )}
    </>
  );
}
