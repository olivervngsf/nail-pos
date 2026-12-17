"use client";
// One React component per Design System piece. They only put kit classes (design/kit/kit.css) on real elements:
// never add a look here; change the kit, then `npm run kit:sync`.
import { EventIcon, type EventKind } from "./EventIcon";
import { useAutoClose } from "@/lib/autoClose";
import { createContext, Fragment, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type KeyboardEvent as RKeyboardEvent, type MouseEvent as RMouseEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import RailAccount from "@/components/RailAccount";
import { useTranslations } from "next-intl";
import { getMenuHidden, onMenuHidden, setMenuHidden } from "@/lib/menuFold";
import { retryParked, subscribe, syncNow, type SyncState } from "@/lib/offline/outbox";
import { CreditRing } from "@/components/CreditRing";
import ReadyAlerts from "@/components/ReadyAlerts";
import SlideLink from "@/components/SlideLink";
import { hide, isHidden, unhide, type Keep } from "@/lib/banners";
import { collapseOut } from "@/lib/motion";
import { useMe } from "@/lib/me";
import { openFind, useFindOn } from "@/lib/find";
import { SMS_ON } from "@/lib/auth";
import { useOpenCount } from "@/lib/checkout/store";
import { useFeed } from "@/lib/feed";
import { IconSwap } from "./IconSwap";
import StatusIcon from "@/components/StatusIcon";
import { NavIcon, type NavIconName } from "./NavIcon";
export { NavIcon, type NavIconName } from "./NavIcon";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------- controls ---------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "primary" | "ghost"; block?: boolean; size?: "sm" };
export function Button({ variant = "default", block, size, className, type = "button", ...p }: BtnProps) {
  return <button type={type} className={cx("btn", variant !== "default" && variant, block && "block", size, className)} {...p} />;
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={o.value === value ? "on" : ""} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Chip({ on, suggested, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean; suggested?: boolean }) {
  return <button type="button" aria-pressed={on} className={cx("chip", on && "on", suggested && "sug", className)} {...p} />;
}

export function Field({ label, hint, error, id, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; id: string }) {
  return (
    <div>
      <label className="lbl" htmlFor={id}>{label}</label>
      <input id={id} className={cx("inp", error && "err")} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-h` : undefined} {...p} />
      {(error || hint) && <div id={`${id}-h`} className={cx("hint", error && "err")}>{error ?? hint}</div>}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={cx("sw", on && "on")} onClick={() => onChange(!on)} />;
}

export function Stepper({ value, onChange, step = 1, min = -Infinity, max = Infinity, format = String, label }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; format?: (v: number) => string; label: string }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <Button aria-label={`Less ${label}`} disabled={value - step < min} onClick={() => onChange(value - step)}>−</Button>
      <b aria-live="polite">{format(value)}</b>
      <Button aria-label={`More ${label}`} disabled={value + step > max} onClick={() => onChange(value + step)}>+</Button>
    </div>
  );
}

/** PIN pad (6 or 10 digits by salon rule; a person's older PIN keeps its own length). Calls onDone with all digits.
 *  A wrong PIN shakes the dots gently (and buzzes once on Android), every time, even when the message is the same. */
export function PinKeypad({ length = 6, onDone, error }: { length?: number; onDone: (pin: string) => void; error?: string }) {
  const [pin, setPin] = useState("");
  const [shake, setShake] = useState(0);
  const [tries, setTries] = useState(0);
  const errRef = useRef(error);
  const lastShake = useRef(0);
  errRef.current = error;
  const nudge = () => {
    if (Date.now() - lastShake.current < 600) return;
    lastShake.current = Date.now();
    setShake((n) => n + 1);
    try { navigator.vibrate?.(40); } catch { /* not on this device */ }
  };
  useEffect(() => { if (error) nudge(); }, [error]);
  useEffect(() => { // same message twice still shakes: look again just after each try
    if (!tries) return;
    const h = setTimeout(() => { if (errRef.current) nudge(); }, 450);
    return () => clearTimeout(h);
  }, [tries]);
  const press = (k: string) => {
    if (k === "del") return setPin((p) => p.slice(0, -1));
    if (pin.length >= length) return;
    const v = pin + k;
    setPin(v);
    if (v.length === length) setTimeout(() => { onDone(v); setPin(""); setTries((n) => n + 1); }, 150);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div key={shake} className={cx("dots", shake > 0 && "shake")} data-shake={shake} aria-label={`${pin.length} of ${length} digits`}>{Array.from({ length }, (_, i) => <i key={i} className={i < pin.length ? "on" : ""} />)}</div>
      <div className="hint err" role="alert" style={{ textAlign: "center", minHeight: 18 }}>{error}</div>
      <div className="keys">
        {"123456789".split("").map((k) => <button key={k} type="button" className="key" onClick={() => press(k)}>{k}</button>)}
        <span />
        <button type="button" className="key" onClick={() => press("0")}>0</button>
        <button type="button" className="key" aria-label="Delete" style={{ fontSize: 16 }} onClick={() => press("del")}>⌫</button>
      </div>
    </div>
  );
}

/** A check mark that draws itself (paid, saved, clocked in). Static with reduced motion. */
export const DrawCheck = ({ size = 28, className }: { size?: number; className?: string }) => (
  <svg className={cx("drawck", className)} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
  </svg>
);

/* ---------- surfaces + lists ---------- */
export const Card = ({ pad, className, ...p }: React.HTMLAttributes<HTMLDivElement> & { pad?: boolean }) => <div className={cx("card", pad && "pad", className)} {...p} />;
export const ListGroup = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cx("group", className)} {...p} />;
export function Row({ size, title, sub, right, className, ...p }: Omit<React.HTMLAttributes<HTMLDivElement>, "title"> & { size?: "xs" | "s" | "m" | "l"; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className={cx("row", size, className)} {...p}>
      <span className="g">{title}{sub && <span className="cap">{sub}</span>}</span>
      {right}
    </div>
  );
}
/* ---------- list row (Dec 15, "one row for every list": samples in the Design System artifact, "ListRow") ----------
 * ONE anatomy: [lead] title / meta ·········· value / valueSub [trail]
 * - lead = avatar or icon; meta always sits under the TITLE, never under the lead.
 * - value = money / time / tag, right, tabular, baseline with the title.
 * - kind "total" = hairline above + bold value; kind "hero" = the value is the big number (tip, total due).
 * - look: "card" (white card, hairlines), "open" (no card, hairlines on the page), "inset" (card, hairline starts at the title). */
export type ListLook = "card" | "open" | "inset";
export function ListCard({ look = "inset", title, className, children, ...p }: Omit<React.HTMLAttributes<HTMLElement>, "title"> & { look?: ListLook; title?: ReactNode }) {
  return (
    <section className={cx("lr-sec", className)} {...p}>
      {title && <h3 className="lr-h">{title}</h3>}
      <div className={cx("lr-list", `lr-${look}`)}>{children}</div>
    </section>
  );
}
export function ListRow({ lead, title, meta, value, valueSub, trail, kind, tone, href, slide, onClick, className, ...p }: Omit<React.HTMLAttributes<HTMLElement>, "title" | "onClick"> & {
  lead?: ReactNode; title: ReactNode; meta?: ReactNode; value?: ReactNode; valueSub?: ReactNode; trail?: ReactNode;
  kind?: "total" | "hero" | "minus"; tone?: "wait" | "ok" | "bad"; href?: string; onClick?: () => void;
  /** `slide` = the page opens with the iPhone-style slide in (src/lib/slideNav.ts). */ slide?: boolean;
}) {
  const body = (
    <>
      {lead && <span className="lr-lead">{lead}</span>}
      <span className="lr-main">
        <span className="lr-t">{title}</span>
        {meta && <span className={cx("lr-m", tone)}>{meta}</span>}
      </span>
      {(value != null || valueSub) && <span className="lr-v">
        {value != null && <span className="lr-vv num" data-count={kind === "hero" ? "hero" : undefined}>{value}</span>}
        {valueSub && <span className="lr-vs">{valueSub}</span>}
      </span>}
      {trail && <span className="lr-tr">{trail}</span>}
      {href && !trail && <span className="lr-chev" aria-hidden>›</span>}
    </>
  );
  const cls = cx("lr", kind, lead ? "has-lead" : null, (href || onClick) && "tap", className);
  if (href && slide) return <SlideLink href={href} className={cls} onClick={onClick} {...(p as React.HTMLAttributes<HTMLAnchorElement>)}>{body}</SlideLink>;
  if (href) return <Link href={href} className={cls} onClick={onClick} {...(p as React.HTMLAttributes<HTMLAnchorElement>)}>{body}</Link>;
  if (onClick) return <button type="button" className={cls} onClick={onClick} {...(p as React.HTMLAttributes<HTMLButtonElement>)}>{body}</button>;
  return <div className={cls} {...(p as React.HTMLAttributes<HTMLDivElement>)}>{body}</div>;
}
/* ---------- settings rows (Dec 13, "Settings like Claude": DESIGN.md R1–R5) ---------- */
/** One settings section: a plain heading (no card, no ALL CAPS) + optional grey lead line + its rows. */
export function SettingSection({ title, lead, children, className, ...p }: Omit<React.HTMLAttributes<HTMLElement>, "title"> & { title?: ReactNode; lead?: ReactNode }) {
  return (
    <section className={cx("sset", className)} {...p}>
      {title && <h2 className="sset-h">{title}</h2>}
      {lead && <p className="sset-lead">{lead}</p>}
      <div className="sset-rows">{children}</div>
    </section>
  );
}
/** One setting: label + one grey line on the left, ONE control on the right (Switch, small Button, `.sel`, value).
 *  `href` = the whole row opens a sub-page (value + ›). `stack` = control goes under the text (long chip lists). */
export function SettingRow({ label, desc, control, value, href, stack, wrap, off, className, ...p }: Omit<React.HTMLAttributes<HTMLElement>, "title"> & {
  label: ReactNode; desc?: ReactNode; control?: ReactNode; value?: ReactNode; href?: string; stack?: boolean; wrap?: boolean; off?: boolean;
}) {
  const cls = cx("srow", stack && "stack", wrap && "wrap", off && "off", className);
  const body = (
    <>
      <span className="srow-t"><span className="srow-l">{label}</span>{desc && <span className="srow-d">{desc}</span>}</span>
      {(control || value || href) && <span className="srow-c">{value != null && <span className="srow-v">{value}</span>}{control}{href && <span className="srow-chev" aria-hidden>›</span>}</span>}
    </>
  );
  return href ? <Link href={href} className={cls} {...(p as React.HTMLAttributes<HTMLAnchorElement>)}>{body}</Link> : <div className={cls} {...(p as React.HTMLAttributes<HTMLDivElement>)}>{body}</div>;
}
export const Tag = ({ tone, children }: { tone?: "jade"; children: ReactNode }) => <span className={cx("tag", tone)}>{children}</span>;
export const Avatar = ({ name, large, src, className }: { name: string; large?: boolean; src?: string; className?: string }) => (
  <span className={cx("av", large && "lg", src && "has-photo", className)} aria-hidden>
    {/* eslint-disable-next-line @next/next/no-img-element -- own profile photo (public link or data: URL) */}
    {src ? <img src={src} alt="" /> : name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?"}
  </span>
);
export const StatusPill = ({ tone, children }: { tone?: "ok" | "warn"; children: ReactNode }) => (
  <span className={cx("pill", tone)}>{tone === "warn" ? <span aria-hidden>▲</span> : <span className="pill-ic" aria-hidden>✓</span>}{children}</span>
);
export function StatTile({ label, value, trend, on, onClick }: { label: string; value: ReactNode; trend?: { text: string; up: boolean }; on?: boolean; onClick?: () => void }) {
  return (
    <button type="button" className={cx("stat", on && "on")} aria-pressed={on} onClick={onClick}>
      <span className="cap">{label}</span>
      <span className="v">{value}</span>
      {trend && <span className={trend.up ? "up" : "down"}>{trend.up ? "▲" : "▼"} {trend.text}</span>}
    </button>
  );
}
export const ProgressBar = ({ value, thickness, ink, label }: { value: number; thickness?: "thin" | "thick"; ink?: boolean; label: string }) => (
  <div className={cx("prog-bar", thickness, ink && "ink")} role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
    <span style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
  </div>
);
/** Data table (Oliver picked Dec 15, Design System card "DataTable"): typed columns, one look per data type.
 *  person = photo + name + grey line, pinned left (the row's open button when there are details) · money = right, $0.00 grey ·
 *  key = the one number that matters (600) · edit = filled box · action = one quiet button, shows on hover (always on touch).
 *  Tap a row = details under it. Totals row at the bottom. Phones (<600px) with `phone` = one ListRow per row.
 *  Old use `<DataTable head rows>` (plain table) still works. */
export type DtType = "text" | "person" | "money" | "key" | "edit" | "action";
export type DtCol<R> = { key: string; head?: ReactNode; type?: DtType; cell: (r: R) => ReactNode; zero?: (r: R) => boolean; total?: ReactNode; totalAttrs?: Record<string, string | boolean>; cls?: string };
type DtAttrs = Record<string, string | boolean | undefined>;
type DtProps<R> = {
  cols: DtCol<R>[]; rows: R[] | null; rowKey: (r: R) => string;
  rowAttrs?: (r: R) => DtAttrs; toggleAttrs?: (r: R) => DtAttrs;
  open?: string | null; onToggle?: (key: string) => void; detail?: (r: R) => ReactNode;
  /** Pick a row (opens a side panel): grey + ink bar on the left, Enter / ↑ ↓ on the keyboard, a mouse click never shows the focus ring. */
  selected?: string | null; onRow?: (r: R) => void;
  phone?: (r: R) => { lead?: ReactNode; title: ReactNode; meta?: ReactNode; value?: ReactNode; valueSub?: ReactNode };
  totalLabel?: ReactNode; loading?: ReactNode; empty?: ReactNode; className?: string; testId?: string;
};
export const DtPerson = ({ name, meta, src }: { name: string; meta?: ReactNode; src?: string }) => (
  <span className="dt-who"><Avatar name={name} src={src} /><span><b>{name}</b>{meta && <span className="dt-m">{meta}</span>}</span></span>
);
export function useNarrow() {
  const [n, setN] = useState(false);
  useEffect(() => {
    const m = window.matchMedia?.("(max-width: 599px)"); if (!m) return;
    const on = () => setN(m.matches); on(); m.addEventListener("change", on); return () => m.removeEventListener("change", on);
  }, []);
  return n;
}
const dtCls = (t?: DtType) => cx(t === "person" && "l stick", (t === "text") && "l", t === "key" && "dt-key", t === "edit" && "edit", t === "action" && "act");
export function DataTable<R>(props: { head: string[]; rows: ReactNode[][] } | DtProps<R>) {
  const narrow = useNarrow();
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => { // details under a row stay the width you can see, even when the table scrolls sideways
    const el = scroll.current; if (!el || typeof ResizeObserver === "undefined") return;
    const set = () => el.style.setProperty("--dt-w", `${el.clientWidth}px`); set();
    const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect();
  });
  if ("head" in props) return (
    <table className="dtable">
      <thead><tr>{props.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{props.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
  const { cols, rows, rowKey, rowAttrs, toggleAttrs, open, onToggle, detail, selected, onRow, phone, totalLabel, loading, empty, className, testId } = props;
  const toggle = (r: R) => onToggle?.(rowKey(r));
  if (narrow && phone) return (
    <div className={cx("dt-phone", className)} data-testid={testId}>
      {rows === null ? <div className="cap">{loading}</div> : rows.length === 0 ? <div className="cap">{empty}</div> : (
        <div className="lr-list lr-inset">{rows.map((r) => {
          const k = rowKey(r), p = phone(r), isOpen = open === k;
          return (
            <div key={k} className={cx("dt-prow", isOpen && "open")} {...rowAttrs?.(r)}>
              <ListRow {...p} onClick={detail ? () => toggle(r) : onRow ? () => onRow(r) : undefined} trail={detail ? <span className="dt-chev" aria-hidden>{isOpen ? "⌃" : "›"}</span> : undefined}
                aria-expanded={detail ? isOpen : undefined} {...toggleAttrs?.(r)} />
              {isOpen && detail && <div className="dt-pdetail">{detail(r)}</div>}
            </div>
          );
        })}</div>
      )}
    </div>
  );
  const span = cols.length;
  return (
    <div className={cx("dt-wrap", className)}>
      <div className="dt-scroll" ref={scroll}>
        <table className="dt" data-testid={testId}>
          <thead><tr>{cols.map((c) => <th key={c.key} scope="col" className={cx(dtCls(c.type), c.cls)}>{c.head}</th>)}</tr></thead>
          <tbody>
            {rows === null ? <tr><td colSpan={span} className="l cap">{loading}</td></tr> : rows.length === 0 ? <tr><td colSpan={span} className="l cap">{empty}</td></tr> : rows.map((r) => {
              const k = rowKey(r), isOpen = open === k;
              return (
                <Fragment key={k}>
                  <tr className={cx((detail || onRow) && "tap", isOpen && "open", onRow && selected === k && "on")} {...rowAttrs?.(r)}
                    {...(onRow ? {
                      tabIndex: 0, "aria-current": selected === k ? "true" as const : undefined,
                      onMouseDown: (e: RMouseEvent) => { if (!(e.target as HTMLElement).closest("input,button,a,select,textarea,label")) e.preventDefault(); },
                      onKeyDown: (e: RKeyboardEvent<HTMLTableRowElement>) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onRow(r); }
                        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); ((e.key === "ArrowDown" ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling) as HTMLElement | null)?.focus(); }
                      },
                    } : {})}
                    onClick={detail || onRow ? (e) => { if (!(e.target as HTMLElement).closest("input,button,a,select,textarea,label")) { if (onRow) onRow(r); else toggle(r); } } : undefined}>
                    {cols.map((c) => (
                      <td key={c.key} className={cx(dtCls(c.type), c.zero?.(r) && "zero", c.cls)}>
                        {c.type === "person" && detail
                          ? <button type="button" className="dt-open" aria-expanded={isOpen} onClick={() => toggle(r)} {...toggleAttrs?.(r)}>{c.cell(r)}</button>
                          : c.cell(r)}
                      </td>
                    ))}
                  </tr>
                  {isOpen && detail && <tr className="dt-more"><td colSpan={span}><div className="dt-detail">{detail(r)}</div></td></tr>}
                </Fragment>
              );
            })}
          </tbody>
          {!!rows?.length && cols.some((c) => c.total != null) && <tfoot><tr>{cols.map((c, i) => (
            <td key={c.key} className={dtCls(c.type)} {...c.totalAttrs}>{i === 0 ? totalLabel : c.total}</td>
          ))}</tr></tfoot>}
        </table>
      </div>
    </div>
  );
}
/** This period (ink) vs last (grey), heights 0..1. */
export function MiniBars({ bars, label }: { bars: { label: string; now: number; last: number }[]; label: string }) {
  return (
    <div className="minibars" role="img" aria-label={label}>
      {bars.map((b) => (
        <div className="b" key={b.label}>
          <div style={{ display: "flex", gap: 3, alignItems: "flex-end", height: "100%", width: "100%" }}>
            <i className="last" style={{ height: `${b.last * 100}%` }} />
            <i style={{ height: `${b.now * 100}%` }} />
          </div>
          <span>{b.label}</span>
        </div>
      ))}
    </div>
  );
}
export const MessageBubble = ({ children }: { children: ReactNode }) => <div className="bubble">{children}</div>;
/** Waiting for data: soft shimmer lines in the shape of what's coming (never "Loading…"). */
export const Skeleton = ({ lines = 3, label = "Loading" }: { lines?: number; label?: string }) => (
  <div role="status" aria-label={label} style={{ display: "flex", flexDirection: "column", gap: 12, padding: "8px 0" }}>
    {Array.from({ length: lines }, (_, i) => <span key={i} className="skel" style={{ height: 14, width: `${[72, 56, 64, 48][i % 4]}%` }} />)}
  </div>
);
/* Empty state (DESIGN.md T19): what it is + why + ONE button to fix it. Skip the button only for good news ("Nothing needs you"). */
export const Empty = ({ title, children, action, testId }: { title: string; children?: ReactNode; action?: ReactNode; testId?: string }) =>
  <div className="empty" data-testid={testId}><div className="h2">{title}</div>{children && <p className="empty-t">{children}</p>}{action && <div className="empty-a">{action}</div>}</div>;

/* ---------- overlays ---------- */
/* Overlay layer (Dec 12): drawers + sheets render into <body>, never inside the screen that opened them.
   Inside the Settings window they used to sit in its stacking layer, so the window's header + X painted over the
   drawer and covered its first fields. One overlay on top: own scrim, focus kept inside, Esc closes only the top one. */
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const overlays: HTMLElement[] = []; // open drawers/sheets, newest last
function useOverlay(box: RefObject<HTMLElement | null>, onClose?: () => void) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const el = box.current;
    if (!host || !el) return;
    overlays.push(el);
    const before = document.activeElement as HTMLElement | null;
    // Mouse screens: first field first (Add member → Name). Touch: the dialog itself, so no keyboard pops up.
    const fine = window.matchMedia?.("(pointer: fine)").matches;
    const first = (fine && el.querySelector<HTMLElement>(".drawer-b input:not([disabled]), .drawer-b select, .drawer-b textarea, .dlg-b input:not([disabled]), .dlg-b select, .dlg-b textarea")) || el;
    if (!el.contains(document.activeElement)) first.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (overlays[overlays.length - 1] !== el) return; // only the top layer answers
      if (e.key === "Escape" && closeRef.current) { e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== "Tab") return;
      const f = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null || n === document.activeElement);
      if (!f.length) { e.preventDefault(); el.focus(); return; }
      const a = f[0], z = f[f.length - 1];
      if (!el.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
      else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      const i = overlays.indexOf(el); if (i >= 0) overlays.splice(i, 1);
      if (before && before.isConnected && !overlays.length) before.focus({ preventScroll: true });
    };
  }, [host, box]);
  return host;
}
/** True inside the Settings window: there every panel opens as a box IN the window, never a side panel (Oliver, Dec 13). */
export const InWindow = createContext(false);
/** `eyebrow` = small grey caps label above the title, says what kind of thing this is ("Client"). */
export function Drawer({ title, eyebrow, onClose, footer, children, className }: { title: string; eyebrow?: string; onClose: () => void; footer?: ReactNode; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const host = useOverlay(box, onClose);
  const boxed = useContext(InWindow);
  const ui = boxed ? (
    <>
      <button className="dlg-scrim" aria-label="Close" tabIndex={-1} onClick={onClose} />
      <div ref={box} className={`dlg dlg-panel${className ? ` ${className}` : ""}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="dlg-h"><h2 className="dlg-t">{eyebrow && <span className="eyebrow dh-eb" data-testid="drawer-eyebrow">{eyebrow}</span>}{title}</h2><button type="button" className="dlg-x" aria-label="Close" onClick={onClose}><XIcon /></button></div>
        <div className="dlg-b">{children}</div>
        {footer && <div className="dlg-f">{footer}</div>}
      </div>
    </>
  ) : (
    <>
      <button className="scrim" aria-label="Close" tabIndex={-1} onClick={onClose} />
      <div ref={box} className={`drawer${className ? ` ${className}` : ""}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className={`drawer-h${eyebrow ? " has-eb" : ""}`}><span className="dh-t">{eyebrow && <span className="eyebrow dh-eb" data-testid="drawer-eyebrow">{eyebrow}</span>}{title}</span><Button variant="ghost" size="sm" aria-label="Close" onClick={onClose}>✕</Button></div>
        <div className="drawer-b">{children}</div>
        {footer && <div className="drawer-f">{footer}</div>}
      </div>
    </>
  );
  return host ? createPortal(ui, host) : null;
}
/** Small centred box for ONE focused job (1–3 fields, one full-width button, one help line). Title + X, Esc, focus kept
 *  inside. Phones: sits at the bottom. Use instead of a side Drawer inside Settings (DESIGN.md R5). */
export function Dialog({ title, onClose, help, footer, children, testId }: { title: string; onClose: () => void; help?: ReactNode; footer?: ReactNode; children?: ReactNode; testId?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const host = useOverlay(box, onClose);
  const ui = (
    <>
      <button className="dlg-scrim" aria-label="Close" tabIndex={-1} onClick={onClose} />
      <div ref={box} className="dlg" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-testid={testId}>
        <div className="dlg-h"><h2 className="dlg-t">{title}</h2><button type="button" className="dlg-x" aria-label="Close" onClick={onClose}><XIcon /></button></div>
        {children && <div className="dlg-b">{children}</div>}
        {footer && <div className="dlg-f">{footer}</div>}
        {help && <p className="dlg-help">{help}</p>}
      </div>
    </>
  );
  return host ? createPortal(ui, host) : null;
}
export function Sheet({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const host = useOverlay(box, onClose);
  const ui = (
    <>
      <button className="scrim" aria-label="Close" tabIndex={-1} onClick={onClose} />
      <div ref={box} className="sheet" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>{children}</div>
    </>
  );
  return host ? createPortal(ui, host) : null;
}
/* ---------- banners + toasts (board "Notifications & Banners", Nov 25) ---------- */
// 4 tones, each with an icon + a bold first word (never colour alone). Every one has an X.
// What X does: hides it for now (the component's own state), for longer on this device (`id` + `keep`),
// or whatever `onClose` says (clear an error, fold into a pill). X on a money error never cancels anything.
export type BannerTone = "info" | "ok" | "warn" | "bad";
const TONE_ICON: Record<BannerTone, ReactNode> = {
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5v.5" /></>,
  ok: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  warn: <path d="M12 6v8M12 18v.5" />,
  bad: <path d="M7 7l10 10M17 7L7 17" />,
};
const XIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>;
export function CloseX({ onClick, label }: { onClick: () => void; label?: string }) {
  const t = useTranslations("sync");
  return <button type="button" className="bn-x" aria-label={label ?? t("close")} data-testid="banner-close" onClick={onClick}><XIcon /></button>;
}
type BannerProps = {
  tone?: BannerTone; title?: ReactNode; children?: ReactNode; action?: ReactNode;
  /** Remember the X on this device under this id, for `keep`. */ id?: string; keep?: Keep;
  onClose?: () => void; /** Full-width strip under the top bar (no corners). */ strip?: boolean;
  className?: string; "data-testid"?: string;
};
export function Banner({ tone = "warn", title, children, action, id, keep = "visit", onClose, strip, className, ...rest }: BannerProps) {
  const [shut, setShut] = useState(false);
  const [memo, setMemo] = useState(!!id); // hidden until storage is read (no flash of a banner closed earlier)
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (id) setMemo(isHidden(id)); }, [id]);
  if (shut || memo) return null;
  const close = () => { if (id) hide(id, keep); collapseOut(box.current, () => { setShut(true); onClose?.(); }); }; // folds away, then goes
  return (
    <div ref={box} className={cx("banner", tone, strip && "strip", className)} role={tone === "bad" ? "alert" : "status"} data-testid={rest["data-testid"]}>
      <svg className="bn-ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{TONE_ICON[tone]}</svg>
      <span className="bn-t">{title && <b>{title}</b>}{title && children ? " " : null}{children}</span>
      {action && <span className="bn-a">{action}</span>}
      <CloseX onClick={close} />
    </div>
  );
}
/** Quick news at the bottom (+ optional Undo). X closes it now; a new message opens it again. */
/** Toasts close by themselves (Dec 15, Oliver: "show a few seconds, then slide out; never wait for a tap"):
 *  TOAST_MS plain, UNDO_MS when there is a button (time to reach it), paused while a mouse / finger / focus is on it.
 *  `onDone(why)` = it left ("time" = timed out, "close" = X): the screen clears its own state there, never with its own timer. */
export const TOAST_MS = 4000;
export const UNDO_MS = 6000;
/** `icon` (Dec 17, Oliver: "icon and text touched") = kit EventIcon / DrawCheck before the words; the kit keeps the gap,
 *  so no screen puts an icon inside `children` by hand. */
export function Toast({ children, icon, action, onDone, ms }: {
  children: ReactNode; icon?: ReactNode; action?: { label: string; onClick: () => void };
  onDone?: (why: "time" | "close") => void; ms?: number;
}) {
  const [shut, setShut] = useState(false);
  const sig = typeof children === "string" ? children : "";
  useEffect(() => setShut(false), [sig]);
  const leave = (why: "time" | "close") => { setShut(true); onDone?.(why); };
  const hold = useAutoClose(shut ? null : `t:${sig}`, () => leave("time"), ms ?? (action ? UNDO_MS : TOAST_MS));
  if (shut) return null;
  return <div className="toast" role="status" data-testid="toast" {...hold}><span className="toast-t">{icon && <span className="toast-ic" aria-hidden="true">{icon}</span>}<span>{children}</span></span>{action && <button type="button" onClick={action.onClick}>{action.label}</button>}<CloseX onClick={() => leave("close")} /></div>;
}

/* ---------- shells ---------- */
/** Sidebar button at the start of every top bar: hide / show the left menu (per device). Only shows on screens with a left menu, 600px+. */
export function MenuToggle() {
  const t = useTranslations("kit");
  const [hidden, setHidden] = useState(false);
  useEffect(() => { setHidden(getMenuHidden()); return onMenuHidden(setHidden); }, []);
  const label = hidden ? t("menuShow") : t("menuHide");
  return (
    <button type="button" className="menu-tg" aria-label={label} title={label} aria-pressed={!hidden} data-testid="menu-toggle" onClick={() => setMenuHidden(!hidden)}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="3.5" /><path d="M8.5 8.5v7" /></svg>
    </button>
  );
}
/** One top bar for every desk screen (board "Top Bar · One Rule", Nov 26):
 *  left = page name + one short fact (never the salon name) · middle = `find` (search / scan, only where people look
 *  things up) · right = `children` (Saved pill, small extras) then `action` = the ONE dark main button, far right.
 *  `back` = "‹ Back" built in, so no screen hand-makes it. */
/** Search button in the top bar on desk screens = opens Find anything (Ctrl/⌘ K). */
function FindButton() {
  const on = useFindOn();
  const t = useTranslations("find");
  if (!on) return null;
  return (
    <button type="button" className="btn ghost sm bar-findbtn" aria-label={t("btn")} title={t("btn")} onClick={openFind} data-testid="find-open">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
    </button>
  );
}
// Page width (Dec 15, DESIGN.md Layout rules L1–L3): the area under the TopBar. Every desk/owner page picks ONE:
// "full" = work surfaces (calendar, boards, close day, wide table + side panel); "contained" = reading pages, content
// at most 1200px (--page-max), centered. Never a hand-made max-width on a page. `as="div"` when the page holds its own <main>.
export type PageWidth = "full" | "contained";
export function Page({ width, as = "main", className, children, ...rest }: HTMLAttributes<HTMLElement> & { width: PageWidth; as?: "main" | "div" }) {
  const Tag = as;
  return <Tag className={`page page-${width}${className ? ` ${className}` : ""}`} data-page={width} {...rest}>{children}</Tag>;
}
/** One live item the screen knows about right now (calendar overlaps, a client waiting…). */
export type BellTone = "bad" | "watch" | "ok" | "info";
export type BellLive = { id: string; /** An event (e.g. "here" = checked in) shows its shared icon instead of the tone mark. */ kind?: EventKind; text: ReactNode; sub?: ReactNode; tone?: BellTone; onClick?: () => void; act?: ReactNode };
// Problems already looked at (Dec 15, Oliver: "opening the bell should clear the number"). Still listed while true;
// only a NEW one counts again. Per tab (sessionStorage), so a fresh day starts clean.
const BELL_SEEN = "nailpos.bellSeen";
const bellSeen = (): Set<string> => { try { return new Set(JSON.parse(sessionStorage.getItem(BELL_SEEN) ?? "[]")); } catch { return new Set(); } };
/** Never colour alone: the app's one StatusIcon (✕ needs you · ! watch · ✓ good); plain news = a quiet dot. */
const BellMark = ({ tone = "info" }: { tone?: BellTone }) => (
  <span className="bell-mk">{tone === "info" ? <span className="bell-dot" aria-hidden /> : <StatusIcon tone={tone === "ok" ? "good" : tone} />}</span>);
/** The Bell (Dec 16): every desk top bar. "Now" = what this screen sees live (`live`); "Earlier" = alerts that left by
 *  themselves on this device (Ready to pay, Checked in, New booking), so a missed one is never lost. Opening it = read. */
/** Live problems on THIS screen (calendar: overlaps, cover, long waits). Everything that happened lives in Activity
 *  (Dec 15, option C: Activity replaces the stored Bell), so the pop-up ends with a link there. */
export function Bell({ live = [] }: { live?: BellLive[] }) {
  const t = useTranslations("kit");
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(() => new Set());
  useEffect(() => { setSeen(bellSeen()); }, []);
  const box = useRef<HTMLSpanElement>(null);
  const ids = live.map((x) => x.id).join("|");
  useEffect(() => {
    if (!open) return;
    const all = new Set([...bellSeen(), ...ids.split("|").filter(Boolean)]);
    try { sessionStorage.setItem(BELL_SEEN, JSON.stringify([...all].slice(-200))); } catch { /* private mode */ }
    setSeen(all);
  }, [open, ids]);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  const count = live.filter((x) => !seen.has(x.id)).length;
  return (
    <span className="cal-alertwrap bell" ref={box}>
      <button type="button" className={`cal-alertbtn ${count ? "on" : ""}`} onClick={() => setOpen((x) => !x)} aria-expanded={open}
        aria-label={`${t("bell")} ${count}`} data-live={live.length} title={t("bell")} data-testid="alerts">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4" /></svg>
        {count > 0 && <span className="cal-acount" data-testid="bell-count">{count}</span>}</button>
      {open && <div className="cal-alp card" role="dialog" aria-label={t("bell")} data-testid="bell-pop">
        {live.length === 0 && <div className="cap bell-empty">{t("bellEmpty")}</div>}
        {live.map((x) => (
          <button key={x.id} type="button" className="cal-alr bell-r" onClick={() => { setOpen(false); x.onClick?.(); }}>
            {x.kind ? <EventIcon kind={x.kind} size="sm" /> : <BellMark tone={x.tone} />}<span className="bell-t"><b>{x.text}</b>{x.sub && <span className="cap">{x.sub}</span>}</span>
            {x.act && <span className="btn sm bell-act">{x.act}</span>}</button>))}
        <Link href="/activity" className="btn sm bell-all" onClick={() => setOpen(false)} data-testid="bell-all">{t("bellAll")}</Link>
      </div>}
    </span>
  );
}
export function TopBar({ title, fact, back, find, action, children, bell }: {
  title: ReactNode; fact?: ReactNode; back?: { href: string; label: ReactNode }; find?: ReactNode; action?: ReactNode; children?: ReactNode;
  /** This screen's live problems (a list = show the Bell). Off by default: what happened lives in Activity (left menu). */
  bell?: BellLive[] | false;
}) {
  return (
    <header className={`bar${find ? " has-find" : ""}`}>
      <MenuToggle />
      {back && <Link className="btn ghost sm bar-back" href={back.href} data-testid="bar-back">‹ {back.label}</Link>}
      <span className="title" data-testid="bar-title">{title}{fact != null && fact !== "" && <span className="bar-fact"> · {fact}</span>}</span>
      {find && <div className="bar-find">{find}</div>}
      <FindButton />
      {Array.isArray(bell) && <Bell live={bell} />}
      {children}
      {action}
    </header>
  );
}
export function PhoneBar({ title, left, right }: { title: ReactNode; left?: ReactNode; right?: ReactNode }) {
  return <header className="pbar"><span style={{ minWidth: 70 }}>{left}</span><span>{title}</span><span style={{ minWidth: 70, textAlign: "right" }}>{right}</span></header>;
}
export function PhoneTabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string; icon?: NavIconName }[]; value: T; onChange: (v: T) => void }) {
  return <nav className="ptabs">{tabs.map((t) => <button key={t.value} type="button" className={t.value === value ? "on" : ""} aria-current={t.value === value ? "page" : undefined} onClick={() => onChange(t.value)}>{t.icon && <NavIcon name={t.icon} />}{t.label}</button>)}</nav>;
}

const MENU = [
  { name: "Today", href: "/today", icon: "today" },
  { name: "Calendar", href: "/calendar", icon: "calendar" },
  { name: "Checkout", href: "/checkout", icon: "checkout" },
  { name: "Clients", href: "/clients", icon: "clients" },
  { name: "Activity", href: "/activity", icon: "activity" },
  { name: "Numbers", href: "/numbers", icon: "numbers" },
  { name: "Close day", href: "/close-day", icon: "closeday" },
] as const;
export type MenuItem = (typeof MENU)[number]["name"] | "Me" | "More";
const MORE_HREF = "/me/more"; // a plain link like the other menu items (full page load keeps each screen light)
/** Desktop left menu (design/kit/rail.py). Same on every desk screen; only the active item changes. Bottom: profile pop-up. */
export function LeftMenu({ active, salonInitials = "NP", me }: { active: MenuItem; salonInitials?: string; me?: string }) {
  // Numbers (Owner Insights) is the owner's own tab: the owner's own login (on a salon device signed in with it: only while the
  // owner is the one unlocked by PIN). The database checks the same (numbers_facts = is_owner), so a QR device never shows it.
  const who = useMe();
  const owner = who.me?.role === "owner" && (!who.isDevice || who.acting?.role === "owner");
  // Open tickets waiting to be charged: a count on Checkout (orange when a tech already finished one).
  const open = useOpenCount(SMS_ON ? who.me?.salonId ?? "" : undefined);
  // Activity = every notice in one place (Dec 15, option C): dot count of what this login hasn't seen yet.
  const feed = useFeed(who.me?.salonId, false);
  // "You are here" moves the moment you tap (filled icon + pill), not when the next page has loaded.
  const [going, setGoing] = useState<MenuItem | null>(null);
  const here = going ?? active;
  const tap = (name: MenuItem) => (e: RMouseEvent) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) setGoing(name); };
  useEffect(() => {
    const back = () => setGoing(null); // page kept by the browser (back button): show where we really are
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);
  return (
    <nav className="rail" aria-label="Menu">
      <div className="logo">{salonInitials}</div>
      {MENU.filter((m) => m.name !== "Numbers" || owner || active === "Numbers").map((m) => (
        <a key={m.name} href={m.href} onClick={tap(m.name)} className={cx(m.name === here && "on", (m.name === "Close day" || m.name === "Numbers" || m.name === "Clients") && "rail-wide")} aria-current={m.name === active ? "page" : undefined}>
          <NavIcon name={m.icon} />
          {m.name}
          {m.name === "Checkout" && open.open > 0 && <span className={cx("rail-badge", open.ready > 0 && "ready")} data-testid="open-badge"
            aria-label={`${open.open} open`}>{open.open > 9 ? "9+" : open.open}</span>}
          {m.name === "Activity" && feed.unread > 0 && <span className="rail-badge" data-testid="activity-badge"
            aria-label={`${feed.unread} new`}>{feed.unread > 9 ? "9+" : feed.unread}</span>}
        </a>
      ))}
      {/* phones: Close day + the profile live under More (a list page), so the bar holds 5 big targets */}
      <a href={MORE_HREF} onClick={tap("More")} className={cx("rail-more", here === "More" && "on")} aria-current={active === "More" ? "page" : undefined} data-testid="menu-more">
        <NavIcon name="more" />
        More
      </a>
      <div style={{ flex: 1 }} />
      <CreditRing />
      <RailAccount initial={me} />
      {/* A tech tapped Finish on their phone → "Kim finished · Charge $85" on every desk screen (not on a tech's own login). */}
      {(who.isDevice || who.me?.role !== "tech") && <ReadyAlerts salonId={SMS_ON ? who.me?.salonId : undefined} />}
    </nav>
  );
}

/* ---------- sync status (offline-first) ---------- */
export function useSyncState() {
  const [s, setS] = useState<SyncState>({ pending: 0, parked: 0, online: true, syncing: false });
  useEffect(() => subscribe(setS), []);
  return s;
}

// Offline / not-saved banners FOLD into the sync pill when closed: they must stay known (tap the pill = open again).
// Back online clears the fold, so the next time the internet drops the banner shows again; a new failure reopens it.
const FOLD = "fold-sync";
const foldSubs = new Set<(f: boolean) => void>();
const setFold = (f: boolean) => { if (f) hide(FOLD, "visit"); else unhide(FOLD); foldSubs.forEach((fn) => fn(f)); };
function useFold() {
  const [f, setF] = useState(false);
  useEffect(() => { setF(isHidden(FOLD)); foldSubs.add(setF); return () => { foldSubs.delete(setF); }; }, []);
  return f;
}

/** Online / Offline · saved / Syncing pill for every top bar and footer. */
export function SyncPill() {
  const t = useTranslations("sync");
  const s = useSyncState();
  const folded = useFold();
  const open = folded ? { onClick: () => setFold(false), "aria-label": t("openAgain") } : {};
  // a save that just went through gets a little tick for a moment (then the plain dot)
  const busy = !!(s.syncing || s.pending);
  const wasBusy = useRef(false);
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    if (wasBusy.current && !busy && s.online && !s.parked) { setJustSaved(true); const h = setTimeout(() => setJustSaved(false), 1800); wasBusy.current = busy; return () => clearTimeout(h); }
    wasBusy.current = busy;
  }, [busy, s.online, s.parked]);
  // A setting saved straight to the server (Settings, save on change) ticks the same pill: one "Saved" place, not two.
  useEffect(() => {
    let h: ReturnType<typeof setTimeout> | undefined;
    const on = () => { setJustSaved(true); clearTimeout(h); h = setTimeout(() => setJustSaved(false), 1800); };
    window.addEventListener("nailpos:saved", on);
    return () => { window.removeEventListener("nailpos:saved", on); clearTimeout(h); };
  }, []);
  if (!s.online) return <button type="button" className="pill warn" style={{ cursor: folded ? "pointer" : "default", font: "inherit", fontSize: 12, color: "var(--ink)" }} data-testid="sync-pill" data-state="offline" {...open}><span aria-hidden>▲</span>{s.pending ? t("waiting", { count: s.pending }) : t("offline")}</button>;
  // Something the server kept refusing: kept on this device, but someone needs to look (hover shows why).
  // Tap to send them again (e.g. after signing in, or once the server is fixed).
  if (s.parked) return <button type="button" className="pill warn" style={{ cursor: "pointer", font: "inherit", fontSize: 12, color: "var(--ink)" }} data-testid="sync-pill" data-state="stuck" title={s.lastError} onClick={() => void retryParked().then(syncNow)}><span aria-hidden>!</span>{t("stuck", { count: s.parked })}</button>;
  if (s.syncing || s.pending) return <span className="pill" data-testid="sync-pill" data-state="syncing"><span className="spin-sm" aria-hidden />{t("syncing")}</span>;
  return <span className="pill ok" data-testid="sync-pill" data-state="online" title={t("saved")}><IconSwap k={justSaved ? "ck" : "dot"}>{justSaved ? <DrawCheck size={12} className="pill-ck" /> : <span className="pill-ic" aria-hidden>✓</span>}</IconSwap><span className="pill-t">{t("saved")}</span></span>;
}

/** Strip under the top bar while offline, or when something didn't save. X folds it into the sync pill. */
export function OfflineBanner() {
  const t = useTranslations("sync");
  const s = useSyncState();
  const folded = useFold();
  const [parkedSeen, setParkedSeen] = useState(0);
  useEffect(() => { if (s.online && !s.parked && folded) setFold(false); }, [s.online, s.parked, folded]);
  useEffect(() => { if (s.parked > parkedSeen) { if (parkedSeen) setFold(false); setParkedSeen(s.parked); } else if (s.parked < parkedSeen) setParkedSeen(s.parked); }, [s.parked, parkedSeen]);
  if (folded) return null;
  if (s.parked) return <Banner strip tone="bad" title={t("stuckTitle", { count: s.parked })} onClose={() => setFold(true)} data-testid="stuck-banner"
    action={<button type="button" className="btn sm" onClick={() => void retryParked().then(syncNow)}>{t("retry")}</button>}>{t("stuckText")}</Banner>;
  if (!s.online) return <Banner strip tone="warn" title={t("offlineTitle")} onClose={() => setFold(true)} data-testid="offline-banner">{t("offlineText")}</Banner>;
  return null;
}
export { DateField, DatePicker, DateRangePicker, MonthPicker, type RangePreset } from "./DatePicker";
export { TimePicker, timeList, fmt12 } from "./TimePicker";
export { IconSwap } from "./IconSwap";
export { Swap } from "./Swap";
export { EventIcon, EVENT_PATHS, type EventKind } from "./EventIcon";
