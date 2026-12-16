"use client";
// Client side panel (design "Twenty CRM ideas" frame B, Dec 3): tap a client → a panel on the right, the list stays put.
// Facts on top, then one timeline (booked, paid, checked in, note, gift card). ‹ › = previous / next client in the list,
// "Open full page ↗" = /clients/<id> (frame B2). Phones: the same panel as a sheet from the bottom (frame "A + B · phone").
import { withFrom } from "@/lib/flowBack";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Button, Segmented } from "@/components/kit";
import { NEW_FOR, addNote, dueBack, isDesk, last4, phoneViewed, type Profile, type Who } from "@/lib/clients";
import { isMasked } from "@/lib/clientContact";
import { buildTimeline } from "@/lib/clientTimeline";
import { dayKey } from "@/lib/booking/grid";
import { $, initials, phone, useDate } from "./ClientParts";
import { ConsentNote, NoteDrawer } from "./ClientProfile";
import { TimelineList, useClientAppts } from "./Timeline";

type Tab = "timeline" | "tickets" | "notes" | "gift";

/** Tags under the name: Regular / Lost, usual tech, points, gift card left. */
export function ClientTags({ p }: { p: Profile }) {
  const t = useTranslations("clientPanel");
  const gift = p.gift_cards.reduce((a, g) => a + Number(g.balance_cents), 0);
  return (
    <div className="cpx-tags">
      {p.tag === "regular" && <span className="tag jade">{t("regular")}</span>}
      {p.tag === "lost" && <span className="tag cl-lost">{t("lost")}</span>}
      {p.tag === "new" && <span className="tag">{t("new")}</span>}
      {p.usual_staff && <span className="tag">{t("usually", { name: p.usual_staff })}</span>}
      {!!p.points && <span className="tag">{t("points", { n: p.points })}</span>}
      {gift > 0 && <span className="tag">{t("gift", { amount: $(gift).replace(/\.00$/, "") })}</span>}
    </div>
  );
}

/** "about 3 weeks · next due Dec 18" */
export function useEvery() {
  const t = useTranslations("clientPanel");
  const date = useDate();
  return (p: Profile) => {
    const due = dueBack(p.stats.gap_days, p.stats.last_visit);
    return p.stats.gap_days && due ? t("everyDue", { n: Math.max(1, Math.round(p.stats.gap_days / 7)), date: date(due.on.toISOString()) }) : t("everyNone");
  };
}

/** Masked phone (••last 4); owner / manager can Show the full number (written to the activity log). */
export function PhoneMask({ who, p, say }: { who: Who; p: Profile; say: (s: string) => void }) {
  const t = useTranslations("clients");
  const [show, setShow] = useState(false);
  if (!p.phone) return null;
  const toggle = async () => {
    if (!show) { try { await phoneViewed(who, p); } catch (e) { return say((e as Error).message); } }
    setShow(!show);
  };
  return <>
    <span data-testid="client-phone">{show ? phone(p.phone) : t("phoneMasked", { last4: last4(p.phone) })}</span>
    {p.can_edit && !isMasked(p.phone) && <Button size="sm" className="act-sm" onClick={() => void toggle()} title={t("lockShow")} data-testid="phone-show">{show ? t("hide") : t("show")}</Button>}
  </>;
}

/** Small chevron for ‹ › buttons: a real icon, so the button keeps its shape and the arrow sits centred. */
const Chev = ({ d }: { d: "l" | "r" }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d === "l" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} /></svg>);

export function newTicketFor(p: Profile) {
  try { sessionStorage.setItem(NEW_FOR, JSON.stringify({ id: p.id, phone: p.phone ?? "", name: p.name })); } catch { /* private mode */ }
}

export function ClientPanel({ who, p, onClose, onPrev, onNext, reload, say }: {
  who: Who; p: Profile; onClose: () => void; onPrev?: () => void; onNext?: () => void; reload: () => void; say: (s: string) => void;
}) {
  const t = useTranslations("clientPanel");
  const tc = useTranslations("clients");
  const date = useDate();
  const f = useFormatter();
  const router = useRouter();
  const every = useEvery();
  const [tab, setTab] = useState<Tab>("timeline");
  const [note, setNote] = useState("");
  const [care, setCare] = useState(false);
  const appts = useClientAppts(who, p);
  const events = useMemo(() => buildTimeline(p, appts), [p, appts]);
  const desk = isDesk(who.role);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !care) onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, care]);
  useEffect(() => setTab("timeline"), [p.id]);
  const save = async () => {
    if (!note.trim()) return;
    try { await addNote(who, p, note, null); setNote(""); say(t("noteSaved")); reload(); } catch (e) { say(navigator.onLine ? (e as Error).message : tc("needNet")); }
  };
  const gifts = p.gift_cards.filter((g) => Number(g.balance_cents) > 0);
  const notes = p.notes_log.length + (p.care ? 1 : 0);

  return (
    <aside className="cpx" aria-label={t("label")} data-testid="client-panel">
      <button type="button" className="cpx-grab" aria-label={t("close")} onClick={onClose}><span /></button>
      <div className="drawer-h cpx-h">
        <span className="cpx-nav">
          <Button size="sm" className="act-ic" aria-label={t("prev")} title={t("prev")} disabled={!onPrev} onClick={onPrev} data-testid="panel-prev"><Chev d="l" /></Button>
          <Button size="sm" className="act-ic" aria-label={t("next")} title={t("next")} disabled={!onNext} onClick={onNext} data-testid="panel-next"><Chev d="r" /></Button>
        </span>
        <span className="cpx-nav">
          <Link className="btn sm" href={`/clients/${p.id}`} data-testid="open-full">{t("openFull")}</Link>
          <Button variant="ghost" size="sm" aria-label={t("close")} onClick={onClose} data-testid="panel-close">✕</Button>
        </span>
      </div>
      <div className="cpx-scroll">
        <div className="cpx-who">
          <span className="av lg">{initials(p.name)}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="h2 cpx-name">{p.name || `••${last4(p.phone)}`}</div>
            <div className="cap num cpx-sub">
              {p.number ? <span data-testid="client-number">{tc("clientNo", { n: p.number })}</span> : null}
              <PhoneMask who={who} p={p} say={say} />
            </div>
            <div className="cap cpx-since">{t("since", { date: f.dateTime(new Date(p.since), { month: "short", year: "numeric" }) })}</div>
          </div>
          {desk && <Button variant="primary" onClick={() => { newTicketFor(p); router.push(withFrom("/checkout?new=1")); }} data-testid="client-ticket">{t("newTicket")}</Button>}
        </div>
        <ClientTags p={p} />
        {!p.phone && <div className="cl2-strip cl2-nophone cpx-pad" data-testid="no-phone">{tc("needPhone")}</div>}
        <dl className="cpx-facts">
          <div><dt>{t("fUsual")}</dt><dd>{p.usual_service || "—"}</dd></div>
          <div><dt>{t("fEvery")}</dt><dd>{every(p)}</dd></div>
          <div data-testid="client-care"><dt>{t("fCare")}</dt><dd>{p.care || <span className="cap">{t("noCare")}</span>} <Button size="sm" className="act-sm" onClick={() => setCare(true)} data-testid="care-note">{p.care ? t("editCare") : t("addCare")}</Button></dd></div>
          <div><dt>{t("fTexts")}</dt><dd>{desk ? <ConsentNote who={who} p={p} bare /> : null}{!p.texts_ok && <span className="cap">{t("textsNo")}</span>}</dd></div>
        </dl>
        <div className="cpx-tabs">
          <Segmented label={t("tabs")} value={tab} onChange={setTab} options={[
            { value: "timeline", label: t("tabTimeline") }, { value: "tickets", label: t("tabTickets", { n: p.visits.length }) },
            { value: "notes", label: t("tabNotes", { n: notes }) }, { value: "gift", label: t("tabGift") }]} />
        </div>
        <div className="cpx-body">
          {tab === "timeline" && <TimelineList who={who} events={events} />}
          {tab === "tickets" && (p.visits.length ? <ul className="tl-list">{p.visits.map((v) => (
            <li key={v.ticket_id} className="cpx-visit">
              <span className="cap num">{date(v.at)}</span>
              <span className="cpx-vn">{(v.services ?? []).map((s) => s.name).join(" + ") || tc("giftOnly")}</span>
              <span className="num">{$(Number(v.total))}</span>
            </li>))}</ul> : <div className="cap tl-empty">{t("empty")}</div>)}
          {tab === "notes" && <TimelineList who={who} events={events.filter((e) => e.kind === "note" || e.kind === "care")} />}
          {tab === "gift" && (gifts.length || p.points ? <dl className="cpx-facts">
            {gifts.map((g) => <div key={g.last4}><dt>{t("fGift")}</dt><dd className="num">{t("giftVal", { amount: $(Number(g.balance_cents)), last4: g.last4 })}</dd></div>)}
            {!!p.points && <div><dt>{t("fPoints")}</dt><dd className="num">{t("pointsVal", { n: p.points })}</dd></div>}
          </dl> : <div className="cap tl-empty">{t("noGift")}</div>)}
        </div>
      </div>
      <div className="drawer-f cpx-f">
        <input className="inp" aria-label={t("addNote")} placeholder={t("addNotePh")} value={note} onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void save()} data-testid="panel-note" />
        <Button disabled={!note.trim()} onClick={() => void save()} data-testid="panel-note-save">{t("save")}</Button>
        {desk && <Link className="btn cpx-book" href={`/calendar?view=day&d=${dayKey(new Date())}`}>{t("book")}</Link>}
      </div>
      {care && <NoteDrawer kind="care" who={who} p={p} onClose={() => setCare(false)} onSaved={() => { setCare(false); say(tc("saved")); reload(); }} />}
    </aside>
  );
}
