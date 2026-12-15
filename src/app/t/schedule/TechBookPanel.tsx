"use client";
// Tech phone 6 (Dec 14, Oliver: "experience on calendar are not same as owner's … build like components, so nail tech and
// owner or front desk are similar"). The SAME New booking panel as the desk (components/booking/BookParts: numbered
// steps, stepper, services list, time box, read back, one Book button), opened right on My calendar at the time the
// tech tapped or dragged. What a tech gets = bookPowers("tech"):
// - Client = only MY clients (my_clients: Due back first, then Recent, ••last 4) or + New client (phone + name).
//   Never the salon's client list.
// - No Tech step (always me), no Booked-from (saved as from the tech's phone), no Repeat.
// - Custom service = this booking only (never saved to the menu); a note (Oliver, Dec 14).
// - Services: tap to add, tap again to remove (staff_book books each service once).
// - The server re-checks the time under a lock (staff_book): taken / off / not my client come back as one plain line.
import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, Drawer } from "@/components/kit";
import { BkReadBack, BkStep, BkStepper, MoreFold, BookFoot, RbRow, RbServices, ServicePicker, WhenFields, useMinWidth, useStepSpy } from "@/components/booking/BookParts";
import { e164, rpc } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import { fmtPhone, phoneOk } from "@/lib/onboarding/data";
import { DEMO_DESK, type DeskService } from "@/lib/desk";
import { getSupabase } from "@/lib/supabase/client";
import { allAppts, pullAppts, putAppt } from "@/lib/booking/appts";
import { addDays, at, dayKey, fmtMin, minutesOf } from "@/lib/booking/grid";
import { splitClients, isDue, lateDays, type MyClient } from "@/lib/booking/myClients";
import { floorMin } from "@/lib/booking/techday";
import { markMine } from "@/app/t/TechNews";
import { CustomService, type CustomCtx } from "@/app/calendar/CustomService";
import { useMyClients } from "../data";
import type { TechMe } from "../tech";

export type TechDraft = { day: string; start: number };
type Picked = { id?: string; name: string; phone: string; last?: MyClient["last"] };
const KEYS = ["client", "service", "when"] as const;
type K = (typeof KEYS)[number];

/** The salon menu for the tech (cached on the phone for offline). Test copy = the sample menu. */
function useMenu(me: TechMe) {
  const [list, setList] = useState<DeskService[]>(() => (me.live ? [] : DEMO_DESK.services));
  useEffect(() => {
    if (!me.live) return;
    const key = `nailpos.techMenu.${me.salonId}`;
    try { const c = localStorage.getItem(key); if (c) setList(JSON.parse(c)); } catch { /* private mode */ }
    void getSupabase()?.from("services").select("id,category,name,minutes,price_cents,price_from").eq("salon_id", me.salonId).is("archived_at", null).order("sort")
      .then(({ data }) => {
        if (!data) return;
        const l = data.map((s) => ({ id: s.id, cat: s.category ?? "", name: s.name, minutes: s.minutes, cents: Number(s.price_cents), priceFrom: !!s.price_from }));
        setList(l); try { localStorage.setItem(key, JSON.stringify(l)); } catch { /* full */ }
      });
  }, [me]);
  return list;
}

export function TechBookPanel({ me, draft, onClose, onBooked }: { me: TechMe; draft: TechDraft; onClose: () => void; onBooked: (id: string, first: string, when: string) => void }) {
  const t = useTranslations("techBook");
  const tc = useTranslations("calendar");
  const wide = useMinWidth(1100);
  const menu = useMenu(me);
  // ── client: only my clients, or a new one ──
  const [q, setQ] = useState("");
  const { list: mine, offline } = useMyClients(me, q);
  const [client, setClient] = useState<Picked | null>(null);
  const [adding, setAdding] = useState(false);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [clientOpen, setClientOpen] = useState(true);
  const now = useMemo(() => new Date(), []);
  const { due, recent } = useMemo(() => splitClients(mine ?? [], now), [mine, now]);
  const shownClients = q ? [...due, ...recent] : [...due, ...recent].slice(0, 6);
  const newOk = phoneOk(phone) && name.trim().length >= 2;
  const who: Picked | null = client ?? (adding && newOk ? { name: name.trim(), phone: e164(phone) } : null);
  const first = (who?.name ?? "").split(" ")[0];
  // ── services (each once) ──
  const [ids, setIds] = useState<string[]>([]);
  const [cx, setCx] = useState<{ name: string; minutes: number; cents: number }[]>([]);
  const [cxOpen, setCxOpen] = useState(false);
  const menuPicked = ids.map((id) => menu.find((s) => s.id === id)).filter((s): s is DeskService => !!s);
  const svcs = [...menuPicked.map((s) => ({ serviceId: s.id, name: s.name, minutes: s.minutes, cents: s.cents })), ...cx];
  const picked = svcs;
  const minutes = svcs.reduce((x, s) => x + s.minutes, 0);
  const cents = svcs.reduce((x, s) => x + s.cents, 0);
  const removeAt = (i: number) => (i < menuPicked.length ? setIds(ids.filter((_, j) => j !== i)) : setCx(cx.filter((_, j) => j !== i - menuPicked.length)));
  const ctx: CustomCtx = useMemo(() => ({ mode: me.live ? "live" : "demo", salonId: me.salonId, services: menu, me: { role: "tech" } }), [me, menu]);
  const cats = useMemo(() => [...new Set(menu.map((s) => s.cat))], [menu]);
  const [note, setNote] = useState("");
  const [more, setMore] = useState(false);
  const usualIds = (client?.last ?? []).map((l) => menu.find((s) => s.id === l.serviceId || s.name === l.name)?.id).filter((x): x is string => !!x);
  const toggle = (s: { id?: string }) => s.id && setIds((x) => (x.includes(s.id!) ? x.filter((y) => y !== s.id) : [...x, s.id!]));
  // ── when ──
  const [day, setDay] = useState(draft.day);
  const [start, setStart] = useState(draft.start);
  const [tText, setTText] = useState<string | null>(null);
  const [tErr, setTErr] = useState(false);
  const floor = floorMin(day, Date.now());
  const len = minutes || 30;
  const mineThatDay = allAppts().filter((a) => a.staffId === me.id && dayKey(new Date(a.start)) === day && !["canceled", "no_show", "walked_out"].includes(a.status))
    .map((a) => ({ name: a.status === "blocked" ? t("brk") : a.client?.name || "—", start: minutesOf(a.start), end: minutesOf(a.end) }));
  const hit = mineThatDay.find((o) => o.start < start + len && start < o.end);
  const past = floor === null || start < floor;
  const today = dayKey(new Date()), tomorrow = dayKey(addDays(new Date(), 1));
  const dayWord = day === today ? tc("today") : day === tomorrow ? tc("b2_tomorrow") : new Date(at(day, 0)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  // ── stepper + book bar ──
  const spy = useStepSpy(KEYS, [wide, clientOpen]);
  const [peek, setPeek] = useState(false);
  const go = (k: K) => { setPeek(false); if (k === "client") setClientOpen(true); spy.go(k); };
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const pick = (c: MyClient) => {
    setClient({ id: c.id, name: c.name, phone: c.phone, last: c.last }); setAdding(false);
    // Their usual comes in with them (one tap to take it off), like Rebook.
    if (!ids.length) { const u = c.last.map((l) => menu.find((s) => s.id === l.serviceId || s.name === l.name)?.id).filter((x): x is string => !!x); if (u.length) setIds(u); }
    if (!wide) setClientOpen(false);
  };
  const ok = !!who && picked.length > 0 && !past && !hit && !tErr && tText === null;
  const why = !who ? t("needClient") : !picked.length ? tc("bk_needSvc") : past ? t("past") : hit ? t("runsInto", { name: hit.name, time: fmtMin(hit.start) }) : "";

  const book = async () => {
    if (!who || !ok) return;
    setBusy(true); setMsg("");
    const id = crypto.randomUUID();
    try {
      if (me.live) {
        markMine(id);
        const r = await rpc<{ ok: boolean; reason?: string }>("staff_book", { p: { id, salonId: me.salonId, ...(who.id ? { clientId: who.id } : { phone: who.phone }), name: who.name, serviceIds: ids, custom: cx, note: note.trim(), day, start } });
        if (!r.ok) { setMsg(t(r.reason === "off" ? "why_off" : r.reason === "client" ? "why_client" : r.reason === "custom" ? "why_custom" : "why_taken")); setBusy(false); return; }
        await pullAppts(me.salonId, at(day, 0), at(dayKey(addDays(new Date(`${day}T12:00:00`), 1)), 0)).catch(() => {});
      } else {
        putAppt({ id, salonId: me.salonId, start: at(day, start), end: at(day, start + minutes), staffId: me.id, client: { id: who.id, name: who.name, phone: who.id ? "" : who.phone },
          services: svcs, status: "booked", source: "staff_phone", note: note.trim(), updatedAt: "" });
      }
      onBooked(id, first, `${dayWord} · ${fmtMin(start)}`);
    } catch { setMsg(t("offline")); }
    setBusy(false);
  };

  const clientRow = (c: MyClient) => { const late = lateDays(c, now); return (
    <button key={c.id} type="button" className={`bk-row tb-cl${client?.id === c.id ? " on" : ""}`} onClick={() => pick(c)} data-testid="tb-client">
      <span className="av" aria-hidden>{c.name[0]}</span>
      <span className="bk-rn"><b>{c.name}</b><span>{[c.phone, c.last.map((s) => s.name).join(" + ")].filter(Boolean).join(" · ")}</span></span>
      {!c.nextAt && isDue(c, now) ? <span className={`tag ${late > 0 ? "warn" : "tcl-soon"}`}>{late > 0 ? t("late", { n: late }) : t("dueSoon")}</span> : null}
    </button>); };

  const clientStep = clientOpen || wide || !who
    ? <BkStep n={1} done={!!who} title={tc("bk_client")} value={who?.name} sref={spy.sref("client")} k="client" data-testid="sec-client">
        {!adding ? <>
          <input className="inp" type="search" placeholder={t("findClient")} aria-label={t("findClient")} value={q} onChange={(e) => setQ(e.target.value)} data-testid="tb-q" />
          {offline && <p className="cap">{t("offlineList")}</p>}
          {mine === null ? <div aria-busy="true" style={{ minHeight: 60 }} />
            : shownClients.length ? <div className="bk-list" data-testid="tb-clients">{shownClients.map(clientRow)}</div>
            : <p className="cap" data-testid="tb-noclient">{q ? t("noMatch", { q }) : t("noClients")}</p>}
          <span className="cap">{t("onlyMine")}</span>
          <Button size="sm" className="act-sm tb-new" onClick={() => { setAdding(true); setClient(null); }} data-testid="tb-new">{t("newClient")}</Button>
        </> : <>
          <div className="bk-two">
            <input className="inp" inputMode="tel" placeholder={tc("phoneFirst")} aria-label={tc("phone")} value={phone} onChange={(e) => setPhone(fmtPhone(e.target.value))} data-testid="book-phone" />
            <input className="inp" placeholder={tc("name")} aria-label={tc("name")} value={name} onChange={(e) => setName(e.target.value)} data-testid="book-name" />
          </div>
          <Button size="sm" className="act-sm tb-new" onClick={() => setAdding(false)}>{t("pickMine")}</Button>
        </>}
      </BkStep>
    : <BkStep n={1} done title={tc("bk_client")} value={who.name} edit={tc("bk_edit")} onEdit={() => setClientOpen(true)} sref={spy.sref("client")} k="client" data-testid="sec-client" />;
  const svcStep = <BkStep n={2} done={picked.length > 0} title={tc("bk_services")} value={picked.length ? `${tc("b2_sum", { n: picked.length, min: minutes })} · ${formatCents(cents)}` : undefined} sref={spy.sref("service")} k="service" data-testid="sec-service">
    <ServicePicker services={menu} count={(id) => (ids.includes(id) ? 1 : 0)} onPick={toggle} wide={wide} usualIds={usualIds} first={first}
      picked={svcs} onRemove={removeAt}
      extra={!cxOpen ? <button type="button" className="bk-cxbtn" onClick={() => setCxOpen(true)} data-testid="cx-open">{tc("b2_custom")}</button>
        : <CustomService desk={ctx} cats={cats} cat0={cats[0] ?? ""} menu={false} onAdd={(c) => setCx((x) => [...x, { name: c.name, minutes: c.minutes, cents: c.cents }])} onClose={() => setCxOpen(false)} />} />
  </BkStep>;
  const noteStep = <MoreFold label={tc("note")} summary={note ? tc("note") : ""} open={more} setOpen={setMore} note={note} setNote={setNote} noteLabel={tc("note")} notePh={tc("notePh")} />;
  const whenStep = <BkStep n={3} done={!past && !hit} title={tc("bk_time")} value={`${dayWord} · ${fmtMin(start)} → ${fmtMin(start + len)}`} sref={spy.sref("when")} k="when" data-testid="sec-when">
    <WhenFields day={day} setDay={setDay} start={start} setStart={setStart} minutes={len} tText={tText} setTText={setTText} tErr={tErr} setTErr={setTErr} minDay={today} bounds={[0, 23 * 60]}
      warn={(past || hit) && <div className="cap bk-warn" data-testid="tb-warn">⚠ {past ? t("past") : t("runsInto", { name: hit!.name, time: fmtMin(hit!.start) })}</div>} />
  </BkStep>;

  const stepper = <BkStepper keys={KEYS} on={spy.on} onGo={go} wide={wide} label={tc("newBooking")}
    done={{ client: !!who, service: picked.length > 0, when: !past && !hit }}
    labels={{ client: tc("bk_client"), service: tc("bk_services"), when: tc("bk_time") }}
    values={{ client: who?.name, service: picked.length ? `${picked.length} · ${formatCents(cents).replace(/\.00$/, "")}` : undefined, when: `${dayWord} ${fmtMin(start)}` }} />;
  const notYet = <span className="bk-rb-none">{tc("bk_notYet")}</span>;
  const readBack = <BkReadBack totalCents={cents}>
    <RbRow k="client" label={tc("bk_client")} onEdit={() => go("client")} body={who ? <><b>{who.name}</b><span>{who.id ? [who.phone, t("yourClient")].filter(Boolean).join(" · ") : `${fmtPhone(phone)} · ${t("newShort")}`}</span></> : notYet} />
    <RbRow k="service" label={tc("bk_services")} onEdit={() => go("service")} stack={picked.length > 0} body={picked.length ? <RbServices services={menu} picked={svcs} onRemove={removeAt} /> : notYet} />
    <RbRow k="when" label={tc("bk_time")} onEdit={() => go("when")} body={<><b className="num">{fmtMin(start)} → {fmtMin(start + len)}</b><span>{dayWord} · {tc("min", { n: len })}</span></>} />
    <RbRow k="who" label={tc("bk_tech")} body={<><b>{t("you", { name: me.name })}</b><span>{hit ? t("runsInto", { name: hit.name, time: fmtMin(hit.start) }) : tc("b2_free")}</span></>} />
  </BkReadBack>;
  const sumLine = [picked.length ? tc("b2_sum", { n: picked.length, min: minutes }) : tc("b2_noSvc"), `${dayWord} ${fmtMin(start)}`].join(" · ");
  const footer = <BookFoot wide={wide} peek={peek} setPeek={setPeek} readBack={readBack} sumLine={sumLine} totalCents={cents} msg={msg}
    button={<Button variant="primary" block disabled={!ok || busy} onClick={() => void book()} data-testid="book-save">{ok ? t("bookAt", { name: first, time: fmtMin(start) }) : why}</Button>} />;

  return (
    <Drawer title={tc("newBooking")} onClose={onClose} footer={footer} className={wide ? "bk-wide" : "bk-narrow"}>
      {wide ? <div className="bk-c">
        <div className="bk-pane">{stepper}{clientStep}{svcStep}{whenStep}{noteStep}</div>
        <div className="bk-pane bk-ticket">{readBack}</div>
      </div> : <>{stepper}{clientStep}{svcStep}{whenStep}{noteStep}</>}
    </Drawer>
  );
}
