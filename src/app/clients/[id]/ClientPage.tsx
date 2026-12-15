"use client";
// Client full page (design "Twenty CRM ideas" frame B2, Dec 3), opened by "Open full page ↗" in the side panel.
// Left: who they are (tags, facts, care note for any staff, private note for owner + manager). Right: 4 numbers, then
// tabs Timeline · Tickets · Bookings · Notes · Photos. The timeline filters by any date range + kind. "‹ Clients" goes
// back to the list with this client's panel open. Phones: one column, Book + New ticket pinned at the bottom.
import { withFrom } from "@/lib/flowBack";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, DateRangePicker, LeftMenu, OfflineBanner, Segmented, SyncPill, Toast, TopBar, type RangePreset, Page } from "@/components/kit";
import { addDaysIso } from "@/components/kit/DatePicker";
import { addNote, getProfile, isDesk, last4, useWho, type Profile, type Who } from "@/lib/clients";
import { buildTimeline, filterTimeline, localDay, TL_GROUPS, type TLGroup } from "@/lib/clientTimeline";
import { dayKey } from "@/lib/booking/grid";
import { $, EditDrawer, PhotoButton, canEditClient, initials, useDate } from "../ClientParts";
import { ConsentNote, NoteDrawer } from "../ClientProfile";
import { ClientTags, PhoneMask, newTicketFor, useEvery } from "../ClientPanel";
import { TimelineList, useClientAppts } from "../Timeline";
import { History } from "./ClientHistory";

type Tab = "timeline" | "tickets" | "bookings" | "notes" | "photos";
const TABS: Tab[] = ["timeline", "tickets", "bookings", "notes", "photos"];

export default function ClientPage({ id }: { id: string }) {
  const t = useTranslations("clientPanel");
  const tc = useTranslations("clients");
  const router = useRouter();
  const { who, err } = useWho();
  const [p, setP] = useState<Profile | null>(null);
  const [edit, setEdit] = useState(false);
  const [toast, setToast] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const say = (s: string) => { setToast(s); setTimeout(() => setToast(""), 3000); };
  const load = useCallback(async () => {
    if (!who) return;
    try { setP(await getProfile(who, id)); setLoadErr(""); } catch (e) { setLoadErr(navigator.onLine ? (e as Error).message : tc("needNet")); }
  }, [who, id, tc]);
  useEffect(() => { void load(); }, [load]);

  if (err) return <Page width="contained" style={{ padding: 24 }}><p className="hint err">{err === "offline" ? tc("needNet") : err}</p></Page>;
  if (!who) return <div className="app" aria-busy="true" />;
  const desk = isDesk(who.role);
  const newTicket = () => { if (p) newTicketFor(p); router.push(withFrom("/checkout?new=1")); };
  const bookHref = `/calendar?view=day&d=${dayKey(new Date())}`;

  return (
    <div className="app cl-app">
      {desk && <LeftMenu active="Clients" salonInitials={initials(who.salonName)} me={who.name[0]} />}
      <div className="col">
        <TopBar title={p ? (p.name || `••${last4(p.phone)}`) : ""} fact={p?.number ? tc("clientNo", { n: p.number }) : undefined}
          back={{ href: desk ? `/clients?c=${id}` : "/t", label: desk ? t("back") : tc("back") }}
          action={desk ? <Button variant="primary" className="cpg-wide" onClick={newTicket} data-testid="client-ticket">{t("newTicket")}</Button> : undefined}>
          <SyncPill />
          {desk && <Link className="btn cpg-wide" href={bookHref}>{t("book")}</Link>}
          {p && canEditClient(who) && <Button className="cpg-wide" onClick={() => setEdit(true)} data-testid="client-edit">{t("edit")}</Button>}
        </TopBar>
        <OfflineBanner />
        {who.mode === "demo" && <div className="demo" style={{ margin: "12px 24px 0" }}>{tc("demo")}</div>}
        {loadErr && <p className="hint err" style={{ padding: 24 }}>{loadErr}</p>}
        {p && <Body key={p.id} who={who} p={p} reload={() => void load()} say={say} />}
        {p && desk && <div className="cl2-pbar cpg-pbar">
          <Link className="btn" href={bookHref}>{t("book")}</Link>
          {canEditClient(who) && <Button onClick={() => setEdit(true)} data-testid="client-edit-phone">{tc("edit")}</Button>}
          <Button variant="primary" onClick={newTicket}>{t("newTicket")}</Button>
        </div>}
      </div>
      {edit && p && <EditDrawer who={who} p={p} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); say(tc("saved")); void load(); }} />}
      {toast && <Toast>{toast}</Toast>}
    </div>
  );
}

function Body({ who, p, reload, say }: { who: Who; p: Profile; reload: () => void; say: (s: string) => void }) {
  const t = useTranslations("clientPanel");
  const tc = useTranslations("clients");
  const date = useDate();
  const every = useEvery();
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof location === "undefined") return "timeline";
    const q = new URLSearchParams(location.search);
    const v = q.get("tab") ?? (q.get("view") === "history" ? "tickets" : "");
    return (TABS as string[]).includes(v) ? (v as Tab) : "timeline";
  });
  useEffect(() => {
    const u = new URL(location.href);
    if (tab === "timeline") u.searchParams.delete("tab"); else u.searchParams.set("tab", tab);
    u.searchParams.delete("view");
    history.replaceState(history.state, "", u);
  }, [tab]);
  const [note, setNote] = useState<"care" | "private" | null>(null);
  const [kind, setKind] = useState<TLGroup>("all");
  const appts = useClientAppts(who, p);
  const events = useMemo(() => buildTimeline(p, appts), [p, appts]);

  // Dates: any day or range, back and forward (house rule). Default = all time, incl. what's booked ahead.
  const today = localDay(new Date().toISOString());
  const first = events.length ? localDay(events[events.length - 1].at) : today;
  const last = events.length && localDay(events[0].at) > today ? localDay(events[0].at) : today;
  const presets: RangePreset[] = [
    { key: "all", label: t("r_all"), from: first < today ? first : today, to: last },
    { key: "year", label: t("r_year"), from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` },
    { key: "30", label: t("r_30"), from: addDaysIso(today, -29), to: today },
    { key: "90", label: t("r_90"), from: addDaysIso(today, -89), to: today },
    { key: "coming", label: t("r_coming"), from: today, to: addDaysIso(today, 365) },
  ];
  const [range, setRange] = useState<{ from: string; to: string; key?: string }>({ from: presets[0].from, to: presets[0].to, key: "all" });
  const shownFrom = range.key === "all" ? "" : range.from, shownTo = range.key === "all" ? "" : range.to;
  const list = filterTimeline(events, kind, shownFrom, shownTo);
  const bookings = filterTimeline(events, "bookings");
  const notes = filterTimeline(events, "notes");
  const gift = p.gift_cards.find((g) => Number(g.balance_cents) > 0);
  const lastVisit = p.stats.last_visit ? (localDay(p.stats.last_visit) === today ? t("today") : date(p.stats.last_visit)) : "—";

  return (
    <Page width="contained" className="cpg">
      <div className="cpg-left">
        <div className="card cpg-card">
          <div className="cpx-who">
            <span className="av lg">{initials(p.name)}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="h2 cpx-name">{p.name || `••${last4(p.phone)}`}</div>
              <div className="cap num cpx-sub"><PhoneMask who={who} p={p} say={say} /><span>{t("since", { date: date(p.since, true) })}</span></div>
            </div>
          </div>
          <ClientTags p={p} />
          {!p.phone && <div className="cl2-strip cl2-nophone" data-testid="no-phone">{tc("needPhone")}</div>}
        </div>
        <dl className="card cpx-facts cpg-facts">
          <div><dt>{t("fUsual")}</dt><dd>{p.usual_service || "—"}</dd></div>
          <div><dt>{t("fEvery")}</dt><dd>{every(p)}</dd></div>
          {!!p.points && <div><dt>{t("fPoints")}</dt><dd className="num">{t("pointsVal", { n: p.points })}</dd></div>}
          {gift && <div><dt>{t("fGift")}</dt><dd className="num">{t("giftVal", { amount: $(Number(gift.balance_cents)), last4: gift.last4 })}</dd></div>}
          {p.birthday && <div><dt>{t("fBirthday")}</dt><dd>{date(p.birthday)}</dd></div>}
          <div><dt>{t("fTexts")}</dt><dd>{isDesk(who.role) ? <ConsentNote who={who} p={p} bare /> : null}{!p.texts_ok && <span className="cap">{t("textsNo")}</span>}</dd></div>
        </dl>
        <div className="card cpg-note" data-testid="client-care">
          <div className="cpg-note-h"><span className="eyebrow">{t("careCard")}</span><Button size="sm" onClick={() => setNote("care")} data-testid="care-note">{t("editCare")}</Button></div>
          {p.care ? <div className="cpg-note-b">{p.care}</div> : <div className="cap">{t("noCare")}</div>}
          {p.care && p.care_by && <div className="cap">{t("by", { name: p.care_by })} · {date(p.care_at ?? null)}</div>}
        </div>
        {p.can_edit && <div className="card cpg-note cpg-priv" data-testid="client-private">
          <div className="cpg-note-h"><span className="eyebrow">{t("privateCard")}</span><Button size="sm" onClick={() => setNote("private")} data-testid="private-note">{t("editCare")}</Button></div>
          {p.private_note ? <div className="cpg-note-b">{p.private_note.body}</div> : <div className="cap">{t("noPrivate")}</div>}
        </div>}
      </div>

      <div className="cpg-right">
        <div className="card cpg-kpis" data-testid="client-kpis">
          <div><span className="eyebrow">{t("kVisits")}</span><b className="num">{p.stats.visits}</b></div>
          <div><span className="eyebrow">{t("kSpent")}</span><b className="num">{$(Number(p.stats.spent)).replace(/\.00$/, "")}</b></div>
          <div><span className="eyebrow">{t("kAvg")}</span><b className="num">{$(Number(p.stats.avg))}</b></div>
          <div><span className="eyebrow">{t("kLast")}</span><b className="num">{lastVisit}</b></div>
        </div>
        <div className="card cpg-tabs">
          <div className="cpg-tabs-h">
            <Segmented label={t("tabs")} value={tab} onChange={setTab} options={[
              { value: "timeline", label: t("tabTimeline") }, { value: "tickets", label: t("tabTickets", { n: p.visits.length }) },
              { value: "bookings", label: t("tabBookings", { n: bookings.length }) }, { value: "notes", label: t("tabNotes", { n: notes.length }) },
              { value: "photos", label: t("tabPhotos", { n: p.photos.length }) }]} />
            {tab === "timeline" && <span className="cpg-filters">
              <DateRangePicker label={t("range")} from={range.from} to={range.to} presets={presets} onChange={(from, to, key) => setRange({ from, to, key })} data-testid="tl-range" />
              <select className="sel" aria-label={t("kinds")} value={kind} onChange={(e) => setKind(e.target.value as TLGroup)} data-testid="tl-kind">
                {(["all", ...Object.keys(TL_GROUPS)] as TLGroup[]).map((k) => <option key={k} value={k}>{t(`k_${k}`)}</option>)}
              </select>
            </span>}
          </div>
          <div className={`cpg-tabs-b ${tab === "tickets" ? "cpg-tickets" : ""}`}>
            {tab === "timeline" && <TimelineList who={who} events={list} actions emptyText={shownFrom || kind !== "all" ? t("emptyRange") : undefined} />}
            {tab === "tickets" && <History who={who} p={p} reload={reload} say={say} />}
            {tab === "bookings" && <TimelineList who={who} events={bookings} actions emptyText={t("noBookings")} />}
            {tab === "notes" && <>
              <NoteAdd who={who} p={p} reload={reload} say={say} />
              <TimelineList who={who} events={notes} />
            </>}
            {tab === "photos" && <div className="cpg-photos" data-testid="photos-tab">
              <PhotoButton who={who} p={p} ticketId={null} onDone={reload} say={say} />
              {p.photos.length ? <div className="cl2-allphotos">{p.photos.map((ph) => (
                // eslint-disable-next-line @next/next/no-img-element -- signed Storage URL
                <img key={ph.id} src={ph.url} alt={tc("photoAlt", { date: date(ph.at) })} className="cl2-photo" />))}</div>
                : <div className="cap">{tc("noPhotos")}</div>}
            </div>}
          </div>
        </div>
      </div>
      {note && <NoteDrawer kind={note} who={who} p={p} onClose={() => setNote(null)} onSaved={() => { setNote(null); say(tc("saved")); reload(); }} />}
    </Page>
  );
}

function NoteAdd({ who, p, reload, say }: { who: Who; p: Profile; reload: () => void; say: (s: string) => void }) {
  const t = useTranslations("clientPanel");
  const tc = useTranslations("clients");
  const [v, setV] = useState("");
  const save = async () => {
    if (!v.trim()) return;
    try { await addNote(who, p, v, null); setV(""); say(t("noteSaved")); reload(); } catch (e) { say(navigator.onLine ? (e as Error).message : tc("needNet")); }
  };
  return <div className="cpg-add">
    <input className="inp" aria-label={t("addNote")} placeholder={t("addNotePh")} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void save()} />
    <Button disabled={!v.trim()} onClick={() => void save()}>{t("save")}</Button>
  </div>;
}
