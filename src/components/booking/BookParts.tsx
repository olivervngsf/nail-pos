"use client";
// The New booking panel, in pieces (Dec 14, Oliver: "build like components, so nail tech and owner / front desk feel the
// same"). The desk's BookDrawer (calendar) and the tech's TechBookPanel (/t/schedule) are both built from these, so a
// change to a step, the stepper, the services list, the time box, the read back or the Book bar lands for every role at
// once. Which parts a role gets: src/lib/booking/bookPowers.ts. Look = board "New booking panel" A + C + E
// (CSS block "New booking panel = A + C" in globals.css).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button, Chip, DatePicker } from "@/components/kit";
import { formatCents } from "@/lib/money";
import { at, dayKey, addDays, fmtMin } from "@/lib/booking/grid";
import { catColor, codeHits, parseTime, withCodes } from "@/lib/booking/serviceCodes";
import type { DeskService } from "@/lib/desk";

export function useMinWidth(px: number) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${px}px)`);
    const f = () => setOn(mq.matches);
    f(); mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [px]);
  return on;
}

/** One numbered step: number turns into ✓ once done; the value sits on the right only when picked (no repeat labels, P1). */
export function BkStep({ n, done, title, value, edit, onEdit, children, sref, k, ...p }: { n: number; done: boolean; title: string; value?: string; edit?: string; onEdit?: () => void; children?: ReactNode; sref?: (el: HTMLElement | null) => void; k?: string } & { "data-testid"?: string }) {
  return (
    <section className={`bk-step${children ? "" : " shut"}`} ref={sref} data-step={k} {...p}>
      <header className="bk-sh">
        <span className={`bk-n${done ? " ok" : ""}`} aria-hidden>{done ? "✓" : n}</span>
        <h3>{title}</h3>
        {value && <span className="bk-sv">{value}</span>}
        {onEdit && <button type="button" className="btn sm act-sm" onClick={onEdit}>{edit}</button>}
      </header>
      {children}
    </section>
  );
}

/** Stepper on top: tap = scroll to that section; the section in view stays marked. */
export function useStepSpy<K extends string>(keys: readonly K[], deps: unknown[]) {
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const [on, setOn] = useState<K>(keys[0]);
  const hold = useRef(0);
  useEffect(() => {
    const els = keys.map((k) => refs.current[k]).filter((x): x is HTMLElement => !!x && x.isConnected);
    if (!els.length || typeof IntersectionObserver === "undefined") return;
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver((list) => {
      list.forEach((e) => seen.set((e.target as HTMLElement).dataset.step ?? "", e.isIntersecting));
      const top = keys.find((k) => seen.get(k));
      if (top && Date.now() > hold.current) setOn(top);
    }, { rootMargin: "-120px 0px -55% 0px" });
    els.forEach((x) => io.observe(x));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  const go = (k: K) => {
    setOn(k); hold.current = Date.now() + 900;
    requestAnimationFrame(() => {
      const el = refs.current[k]; if (!el) return;
      el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    });
  };
  const sref = (k: K) => (el: HTMLElement | null) => { refs.current[k] = el; };
  return { on, go, sref };
}

export function BkStepper<K extends string>({ keys, on, done, labels, values, wide, onGo, label }: { keys: readonly K[]; on: K; done: Record<K, boolean>; labels: Record<K, string>; values: Record<K, string | undefined>; wide: boolean; onGo: (k: K) => void; label: string }) {
  return <nav className="bk-stepper" aria-label={label} data-testid="bk-stepper">{keys.map((k, i) => (
    <button key={k} type="button" className={`bk-stp${on === k ? " on" : ""}${done[k] ? " ok" : ""}`} aria-current={on === k ? "step" : undefined} onClick={() => onGo(k)} data-testid={`stp-${k}`}>
      <span className="bk-stp-n" aria-hidden>{done[k] && on !== k ? "✓" : i + 1}</span>
      <span className="bk-stp-t"><b>{labels[k]}</b>{wide && <span>{values[k] ?? "—"}</span>}</span>
    </button>))}</nav>;
}

const SHOW = 4; // rows per folded group before "Show all"
type Coded = ReturnType<typeof withCodes<DeskService>>[number];
export const Code = ({ cat, code }: { cat: string; code: string }) => { const col = catColor(cat); return <span className="bk-code" style={{ background: col[0], color: col[1] }}>{code}</span>; };

/** Services: search (names or codes P1 G3 ↵), the client's usual as one-tap chips, then the menu: folded groups on
 *  phones + tablets, one scrolling list with a group rail on computers. `count(id)` = how many of it are on the booking
 *  (desk: ×2 allowed; tech: 0 / 1, tap again removes). */
export function ServicePicker({ services, count, onPick, wide, usualIds, first, picked, onRemove, extra }: {
  services: DeskService[]; count: (id: string) => number; onPick: (s: DeskService) => void; wide: boolean; usualIds: string[]; first: string;
  picked: { serviceId?: string; name: string; cents: number }[]; onRemove: (i: number) => void; extra?: ReactNode;
}) {
  const t = useTranslations("calendar");
  const [q, setQ] = useState("");
  const [openG, setOpenG] = useState<string | null | undefined>(undefined);
  const [allG, setAllG] = useState<string[]>([]);
  const [spy, setSpy] = useState<string | null>(null);
  const secRefs = useRef<Record<string, HTMLElement | null>>({});
  const spyHold = useRef(0);
  const coded = useMemo(() => withCodes(services), [services]);
  const cats = useMemo(() => [...new Set(coded.map((s) => s.cat))], [coded]);
  const hits = codeHits(q, coded);
  const ql = q.trim().toLowerCase();
  const matches = ql ? coded.filter((s) => (hits.length ? hits.includes(s) : s.name.toLowerCase().includes(ql) || s.code.toLowerCase().startsWith(ql))) : [];
  const byCat = (c: string) => coded.filter((s) => s.cat === c);
  const usual = usualIds.map((id) => coded.find((s) => s.id === id)).filter((s): s is Coded => !!s).slice(0, 3);
  const spyG = spy ?? cats[0] ?? null;
  const shownG = openG === undefined ? (usual[0]?.cat ?? cats[0] ?? null) : openG;
  const catKey = cats.join("|");
  useEffect(() => {
    if (!wide || q) return;
    const els = Object.values(secRefs.current).filter((x): x is HTMLElement => !!x && x.isConnected);
    if (!els.length || typeof IntersectionObserver === "undefined") return;
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver((list) => {
      list.forEach((e) => seen.set((e.target as HTMLElement).dataset.cat ?? "", e.isIntersecting));
      const top = els.map((x) => x.dataset.cat ?? "").find((c) => seen.get(c));
      if (top && Date.now() > spyHold.current) setSpy(top);
    }, { rootMargin: "-210px 0px -50% 0px" });
    els.forEach((x) => io.observe(x));
    return () => io.disconnect();
  }, [wide, q, catKey]);
  const addCodes = () => { if (!hits.length) return; hits.forEach(onPick); setQ(""); };
  const jump = (c: string) => {
    setSpy(c); spyHold.current = Date.now() + 900;
    const el = secRefs.current[c]; if (!el) return;
    el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };
  const mark = (n: number) => (n > 1 ? `×${n}` : n ? "✓" : "+");
  const svcRow = (s: Coded, sub?: string) => { const n = count(s.id); return (
    <button key={s.id} type="button" className={`bk-row${n ? " on" : ""}`} onClick={() => onPick(s)} data-testid="book-svc">
      <Code cat={s.cat} code={s.code} />
      <span className="bk-rn"><b>{s.name}</b><span>{sub ?? t("min", { n: s.minutes })}</span></span>
      <b className="num">{formatCents(s.cents).replace(/\.00$/, "")}{s.priceFrom ? "+" : ""}</b>
      <span className="bk-plus" aria-hidden>{mark(n)}</span>
    </button>); };
  const svcCard = (s: Coded) => { const n = count(s.id); return (
    <button key={s.id} type="button" className={`bk-card${n ? " on" : ""}`} onClick={() => onPick(s)} data-testid="book-svc">
      <span className="bk-ct"><Code cat={s.cat} code={s.code} /><b>{s.name}</b></span>
      <span className="cap">{t("min", { n: s.minutes })} · {formatCents(s.cents).replace(/\.00$/, "")}{s.priceFrom ? "+" : ""}{n ? ` · ${n > 1 ? `×${n}` : "✓"}` : ""}</span>
    </button>); };
  return <>
    {!wide && picked.length > 0 && <div className="bk-picked">{picked.map((s, i) => { const c = coded.find((x) => x.id === s.serviceId); return (
      <span className="bk-pick" key={i}><Code cat={c?.cat ?? "Custom"} code={c?.code ?? "—"} /><span className="bk-pick-n">{s.name}</span><b className="num">{formatCents(s.cents).replace(/\.00$/, "")}</b>
        <button type="button" className="bk-pick-x" aria-label={`${t("remove")} ${s.name}`} onClick={() => onRemove(i)}>✕</button></span>); })}</div>}
    <div className="bk-search">
      <input className="inp" placeholder={t("bk_search", { n: coded.length })} aria-label={t("allServices")} value={q} onChange={(e) => setQ(e.target.value)} data-testid="book-q"
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCodes(); } if (e.key === "Escape" && q) { e.stopPropagation(); setQ(""); } }} />
      {q && <span className="bk-found cap">{t("bk_found", { n: matches.length })}<button type="button" aria-label={t("bk_clear")} onClick={() => setQ("")}>✕</button></span>}
    </div>
    {hits.length > 0 && <Button variant="primary" onClick={addCodes} data-testid="book-codes">↵ {t("b2_addCodes", { list: hits.map((s) => `${s.code} ${s.name}`).join(" + ") })}</Button>}
    {!q && usual.length > 0 && <div className="bk-usual" data-testid="book-usual"><span className="cap">{first ? t("bk_usual", { name: first }) : t("bk_usualAnon")}</span>
      <div className="bk-chips">{usual.map((s) => <Chip key={s.id} on={count(s.id) > 0} onClick={() => onPick(s)}><Code cat={s.cat} code={s.code} />{s.name}{count(s.id) ? " ✓" : " +"}</Chip>)}</div></div>}
    {q && (matches.length ? <div className="bk-list">{matches.map((s) => svcRow(s, `${t("min", { n: s.minutes })} · ${s.cat}`))}</div> : <p className="cap">{extra ? t("bk_none") : t("bk_noneShort")}</p>)}
    {!q && (wide
      ? <div className="bk-rail-wrap">
          <nav className="bk-rail" aria-label={t("bk_services")}>{cats.map((c) => <button key={c} type="button" className={spyG === c ? "on" : ""} aria-current={spyG === c ? "true" : undefined} onClick={() => jump(c)} data-testid={`rail-${c}`}><i className="bk-dot" style={{ background: catColor(c)[1] }} />{c}</button>)}</nav>
          <div className="bk-all-list">{cats.map((c) => (
            <section key={c} className="bk-sec" data-cat={c} ref={(el) => { secRefs.current[c] = el; }} aria-label={c} data-testid="bk-sec">
              <h4 className="bk-sec-h"><i className="bk-dot" style={{ background: catColor(c)[1] }} />{c}<span>{byCat(c).length}</span></h4>
              <div className="bk-cards">{byCat(c).map(svcCard)}</div>
            </section>))}</div>
        </div>
      : <div className="bk-groups">{cats.map((c) => { const items = byCat(c), open = shownG === c, full = allG.includes(c); return (
          <div key={c} className={`bk-g${open ? " open" : ""}`}>
            <button type="button" className="bk-gh" aria-expanded={open} onClick={() => setOpenG(open ? null : c)}><i className="bk-dot" style={{ background: catColor(c)[1] }} /><b>{c}</b><span className="cap">{items.length}</span><span className="bk-chev" aria-hidden>›</span></button>
            {open && <div className="bk-list">{(full ? items : items.slice(0, SHOW)).map((s) => svcRow(s))}
              {!full && items.length > SHOW && <button type="button" className="bk-all" onClick={() => setAllG([...allG, c])}>{t("bk_showAll", { n: items.length })} ›</button>}</div>}
          </div>); })}</div>)}
    {extra}
  </>;
}

/** Day chips (today, tomorrow, in 2 / 3 / 4 / 6 weeks) + date picker + typed start time with −15 / +15 → end. */
export function WhenFields({ day, setDay, start, setStart, minutes, tText, setTText, tErr, setTErr, minDay, bounds = [8 * 60, 21 * 60], warn }: {
  day: string; setDay: (d: string) => void; start: number; setStart: (m: number) => void; minutes: number;
  tText: string | null; setTText: (v: string | null) => void; tErr: boolean; setTErr: (v: boolean) => void; minDay?: string; bounds?: [number, number]; warn?: ReactNode;
}) {
  const t = useTranslations("calendar");
  const dayIn = (n: number) => dayKey(addDays(new Date(), n));
  const dayLbl = (k: string) => new Date(at(k, 0)).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const commit = () => { if (tText === null) return; const m = parseTime(tText); if (m === null) { setTErr(true); return; } setStart(m); setTText(null); setTErr(false); };
  return <>
    <div className="bk-chips bk-scroll">
      {[0, 1].map((n) => <Chip key={n} on={day === dayIn(n)} onClick={() => setDay(dayIn(n))}>{n === 0 ? t("today") : t("b2_tomorrow")}</Chip>)}
      {[14, 21, 28, 42].map((n) => <Chip key={n} on={day === dayIn(n)} onClick={() => setDay(dayIn(n))}>{t("b2_inWk", { n: n / 7, date: dayLbl(dayIn(n)) })}</Chip>)}
    </div>
    <DatePicker label={t("date")} value={day} min={minDay} onChange={(v) => v && setDay(v)} data-testid="book-date" />
    <div className="bk-time">
      <label className="bk-tbx"><span className="cap">{t("b2_start")}</span>
        <input value={tText ?? fmtMin(start)} onChange={(e) => { setTText(e.target.value); setTErr(false); }} onBlur={commit}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} aria-label={t("time")} data-testid="book-time" /></label>
      <span aria-hidden>→</span>
      <div className="bk-tbx"><span className="cap">{t("b2_end")}</span><b>{fmtMin(start + minutes)}</b></div>
      <div className="bk-nudge">
        <Chip aria-label="−15 min" onClick={() => { setStart(Math.max(bounds[0], start - 15)); setTText(null); }}>−15</Chip>
        <Chip aria-label="+15 min" onClick={() => { setStart(Math.min(bounds[1], start + 15)); setTText(null); }}>+15</Chip>
      </div>
    </div>
    {tErr && <div className="hint err">{t("b2_timeErr")}</div>}
    {warn}
  </>;
}

/** Read back to the client: every pick in one place; Edit jumps to its section. */
export function RbRow({ k, label, body, onEdit, stack }: { k: string; label: string; body: ReactNode; onEdit?: () => void; stack?: boolean }) {
  const t = useTranslations("calendar");
  return (
    <div className={`bk-rb-row${stack ? " stack" : ""}`} data-testid={`rb-${k}`}>
      <span className="bk-rb-k">{label}</span><div className="bk-rb-v">{body}</div>
      {onEdit && <button type="button" className="btn sm act-sm" onClick={onEdit}>{t("bk_edit")}</button>}
    </div>);
}
export function RbServices({ services, picked, onRemove }: { services: DeskService[]; picked: { serviceId?: string; name: string; minutes: number; cents: number }[]; onRemove: (i: number) => void }) {
  const t = useTranslations("calendar");
  const coded = useMemo(() => withCodes(services), [services]);
  return <div className="bk-rb-svcs">{picked.map((x, i) => { const c = coded.find((y) => y.id === x.serviceId); return (
    <div className="bk-rb-svc" key={i}><Code cat={c?.cat ?? "Custom"} code={c?.code ?? "—"} /><span className="bk-rb-sn">{x.name}<small className="num">{t("min", { n: x.minutes })}</small></span><b className="num">{formatCents(x.cents).replace(/\.00$/, "")}</b>
      <button type="button" className="bk-pick-x" aria-label={`${t("remove")} ${x.name}`} onClick={() => onRemove(i)}>✕</button></div>); })}</div>;
}
export function BkReadBack({ children, totalCents }: { children: ReactNode; totalCents: number }) {
  const t = useTranslations("calendar");
  return <div className="bk-rb" data-testid="bk-readback">
    <div className="bk-rb-h"><h3>{t("bk_readBack")}</h3><span className="cap">{t("bk_readBackSub")}</span></div>
    {children}
    <div className="bk-rb-tot"><span className="cap">{t("bk_total")}</span><b className="num">{formatCents(totalCents)}</b></div>
  </div>;
}

/** The Book bar: summary line + total (phones: tap it = the read back), any error, ONE main button, a small note. */
export function BookFoot({ wide, peek, setPeek, readBack, sumLine, totalCents, msg, button, note }: { wide: boolean; peek: boolean; setPeek: (v: boolean) => void; readBack: ReactNode; sumLine: string; totalCents: number; msg?: string; button: ReactNode; note?: string }) {
  return <div className="bk-foot">
    {!wide && peek && <div className="bk-peek" id="bk-peek" data-testid="bk-peek">{readBack}</div>}
    {!wide
      ? <button type="button" className="bk-sum bk-sum-btn" aria-expanded={peek} aria-controls="bk-peek" onClick={() => setPeek(!peek)} data-testid="bk-sum">
          <span>{sumLine}</span><b className="num">{formatCents(totalCents)}</b><span className={`bk-chev${peek ? " up" : ""}`} aria-hidden>›</span></button>
      : <div className="bk-sum"><span>{sumLine}</span><b className="num">{formatCents(totalCents)}</b></div>}
    {msg && <p className="hint err" role="alert" data-testid="book-err">{msg}</p>}
    {button}
    {note && <span className="cap">{note}</span>}
  </div>;
}

/** "More" fold under the steps: repeat (desk only, passed in) + a note (everyone). Opens by itself when it holds something. */
export function MoreFold({ label, summary, open, setOpen, repeat, note, setNote, noteLabel, notePh }: {
  label: string; summary: string; open: boolean; setOpen: (v: boolean) => void; repeat?: ReactNode;
  note: string; setNote: (v: string) => void; noteLabel: string; notePh: string;
}) {
  const shown = open || !!note;
  return <section className="bk-step" data-testid="sec-repeat">
    <button type="button" className="bk-more" aria-expanded={shown} onClick={() => setOpen(!open)}>
      <span>{label}</span><span className="cap">{summary}</span><span className="bk-chev" aria-hidden>›</span></button>
    {shown && <>
      {repeat}
      <textarea className="inp bk-note" placeholder={notePh} aria-label={noteLabel} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} data-testid="book-note" />
    </>}
  </section>;
}
