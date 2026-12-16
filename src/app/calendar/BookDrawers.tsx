"use client";
// Quick-book card (D2: phone first, top services, who is free, time, repeat, reminder texts) and the booking details
// panel (D4 peek / D12 details: confirm, check in → checkout, no-show, cancel, client profile).
import { withFrom } from "@/lib/flowBack";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { SOURCE_KIND_KEY, sourceKind } from "@/lib/booking/sourceTag";
import { Button, Chip, Dialog, Drawer, ListCard, ListRow, EventIcon } from "@/components/kit";
import { e164, rpc } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import { totals } from "@/lib/checkout/ticket";
import { fmtPhone, phoneOk } from "@/lib/onboarding/data";
import { getActing, type Desk } from "@/lib/desk";
import { getTicket, putTicket } from "@/lib/checkout/store";
import { isBlocked, putAppt, type Appt, type ApptService, type ApptSource } from "@/lib/booking/appts";
import { at, fmtMin, isFree, minutesOf, repeatDays } from "@/lib/booking/grid";
import { parseTime } from "@/lib/booking/serviceCodes";
import { BkReadBack, BkStep, MoreFold, BkStepper, BookFoot, RbRow, RbServices, ServicePicker, WhenFields, useMinWidth, useStepSpy } from "@/components/booking/BookParts";
import { bookPowers, type BookPowers } from "@/lib/booking/bookPowers";

const DESK_POWERS = bookPowers("manager", null);
import { isHere } from "@/lib/booking/turns";
import { skillsNeeded } from "@/lib/booking/skills";
import { GoodFit, SkillTags } from "./SkillTags";
import { CustomService } from "./CustomService";
import { ClientFacts } from "./ClientFacts";
import { EditServices } from "./EditServices";
import { canEditServices } from "@/lib/booking/editServices";
import { last4 } from "@/lib/clients";
import { useLang } from "@/components/AppProviders";
import { canContact, dialFor, isMasked, logContact, reminderBody, seesFullPhone, smsHref, telHref, useContactSettings } from "@/lib/clientContact";
import StatusIcon from "@/components/StatusIcon";
import { techTold, useTold } from "@/lib/checkinAlerts";

export type BookDraft = { day: string; start: number; minutes: number; staffId?: string;
  /** "Book a later time" from a waiting walk-in: start with their name, phone and services; the walk-in leaves the waitlist once booked. */
  client?: { id?: string; name: string; phone: string }; services?: ApptService[]; replaces?: Appt };

/** Open (or reuse) the checkout ticket for a booking: client + services with the tech. Saved on the device, synced later. */
export function ticketFor(desk: Desk, a: Appt, staffId: string | null): string {
  const id = a.ticketId && getTicket(a.ticketId) ? a.ticketId : crypto.randomUUID();
  if (!getTicket(id)) {
    const by = getActing()?.membership_id ?? desk.me.membership_id;
    const staffName = desk.staff.find((s) => s.id === staffId)?.name;
    // Walk-in with no phone: keep the name on the ticket (and in its note, which the server keeps).
    const noPhoneName = !a.client?.phone && a.client?.name ? a.client.name : "";
    putTicket({ id, salonId: desk.salonId, status: "open", createdAt: new Date().toISOString(), tips: {}, openedBy: by, deviceId: desk.device?.id,
      note: [noPhoneName, a.note].filter(Boolean).join(" · "),
      client: a.client?.name || a.client?.phone ? { ...(a.client.id ? { id: a.client.id } : {}), phone: a.client.phone ?? "", name: a.client.name } : undefined,
      lines: a.services.map((s) => ({ id: crypto.randomUUID(), serviceId: s.serviceId, name: s.name, minutes: s.minutes, cents: s.cents,
        staffId: staffId ?? undefined, staffName })) }, { now: true });
  }
  return id;
}

/** What the calendar shows: a checked-in ticket that's paid = done. */
export function statusOf(a: Appt): Appt["status"] {
  if (a.status === "arrived" && a.ticketId && (getTicket(a.ticketId)?.status === "paid" || a.ticketStatus === "paid")) return "done";
  return a.status;
}

/** The tech tapped Finish (tech_ready) on this booking's open ticket = ready to pay. This device's ticket copy wins
 *  (the desk may have let the tech add more), else the server's booking row. */
export function finishedOf(a: Appt): { at: string; by: string } | null {
  if (a.status !== "arrived" || !a.ticketId) return null;
  const tk = getTicket(a.ticketId);
  if (tk && tk.status !== "open") return null;
  if (!tk && a.ticketStatus && a.ticketStatus !== "open") return null;
  const at = tk ? tk.readyAt : a.readyAt;
  return at ? { at, by: (tk ? tk.readyBy : a.readyBy) || "" } : null;
}

/** What the client owes before tip: the ticket if this device has it, else the booked services. */
export function dueOf(a: Appt): number {
  const tk = a.ticketId ? getTicket(a.ticketId) : undefined;
  return tk && tk.lines.length ? totals(tk).toPay : a.services.reduce((x, s) => x + s.cents, 0);
}

/** Where a desk booking came from: Online (a message, DM or link; saved as "text") · Phone · Walk-in (Oliver, Dec 14). */
const FROM: [ApptSource, string][] = [["text", "src3_online"], ["phone", "src3_phone"], ["walk_in", "src3_walk_in"]];

type Found = { client_id: string; name: string; notes: string; visits: number; last_services: string | null };

// Section header that stays pinned at the top of the drawer while its section is on screen.
/** Media query hook: true at or above `px` wide (C = two panes on the front desk computer). */
const STEP_KEYS = ["client", "service", "when", "who"] as const;
type StepKey = (typeof STEP_KEYS)[number];

/** New booking (desk: owner, manager, front desk). Built from the shared pieces in components/booking/BookParts (the tech's
 *  phone uses the same ones); which parts show = bookPowers(role). */
export function BookDrawer({ desk, draft, all, onClose, onBooked, onMenuChanged, powers = DESK_POWERS }: { desk: Desk; draft: BookDraft; all: Appt[]; onClose: () => void; onBooked: (n: number, name: string) => void; onMenuChanged?: () => void; powers?: BookPowers }) {
  const t = useTranslations("calendar");
  const wide = useMinWidth(1100);
  const [source, setSource] = useState<ApptSource>("phone");
  // A client on file the viewer may only see as ••7011 (owner-only phones): keep that as it is, tied to the client id.
  const [phone, setPhone] = useState(draft.client?.phone ? (isMasked(draft.client.phone) ? draft.client.phone : fmtPhone(draft.client.phone)) : "");
  const hidden = isMasked(phone) && !!draft.client?.id;
  const [name, setName] = useState(draft.client?.name ?? "");
  const [found, setFound] = useState<Found | null>(null);
  const [svcs, setSvcs] = useState<ApptService[]>(draft.services ?? []);
  const [staffId, setStaffId] = useState<string | undefined>(draft.staffId);
  const [tq, setTq] = useState("");
  const [start, setStart] = useState(draft.start);
  const [tText, setTText] = useState<string | null>(null);
  const [tErr, setTErr] = useState(false);
  const [day, setDay] = useState(draft.day);
  const [rep, setRep] = useState<{ every: number; times: number } | null>(null);
  const [note, setNote] = useState("");
  const [more, setMore] = useState(false);
  const [cx, setCx] = useState(false);
  const [clientOpen, setClientOpen] = useState(true);
  const phoneBox = useRef<HTMLInputElement>(null);
  const [peek, setPeek] = useState(false);
  const spy = useStepSpy(STEP_KEYS, [wide, clientOpen]);
  const minutes = svcs.reduce((a, s) => a + s.minutes, 0) || draft.minutes;
  const totalCents = svcs.reduce((a, s) => a + s.cents, 0);

  // The cursor starts in the phone box (never a focus ring on the first chip). Touch screens skip it: no keyboard jumping up.
  useEffect(() => { if (!draft.client && window.matchMedia("(pointer: fine)").matches) phoneBox.current?.focus({ preventScroll: true }); }, [draft.client]);

  useEffect(() => {
    if (!(phoneOk(phone) || hidden) || desk.mode !== "live") { setFound(null); return; }
    let off = false;
    void rpc<Found[]>("client_lookup", { p_salon: desk.salonId, p_phone: hidden ? phone : e164(phone), p_client: hidden ? draft.client!.id : null }).then((r) => {
      if (off) return;
      const c = r[0] ?? null;
      setFound(c);
      if (c?.name && !name) setName(c.name);
    }).catch(() => { /* offline: book anyway */ });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, desk.mode, desk.salonId]);

  // The client's usual: what they booked before (this device's calendar) + their last visit from the lookup. One tap each.
  const usualIds = useMemo(() => {
    if (!phoneOk(phone)) return [];
    const p = e164(phone), n = new Map<string, number>();
    for (const a of all) if (a.client?.phone === p && a.status !== "canceled") for (const s of a.services) if (s.serviceId) n.set(s.serviceId, (n.get(s.serviceId) ?? 0) + 1);
    for (const nm of (found?.last_services ?? "").split(/\s*[,·+]\s*/)) { const s = desk.services.find((x) => x.name.toLowerCase() === nm.toLowerCase()); if (s?.id) n.set(s.id, (n.get(s.id) ?? 0) + 2); }
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }, [phone, all, found, desk.services]);
  const cats = useMemo(() => [...new Set(desk.services.map((s) => s.cat))], [desk.services]);
  const first = (name.trim() || found?.name || "").split(" ")[0];
  const goStep = (k: StepKey) => { setPeek(false); if (k === "client") setClientOpen(true); spy.go(k); };

  const busyOf = (sid: string) => all
    .filter((a) => a.staffId === sid && a.status !== "canceled" && a.status !== "no_show" && new Date(a.start).toDateString() === new Date(at(day, 0)).toDateString())
    .map((a) => ({ id: a.id, start: minutesOf(a.start), end: minutesOf(a.end) }));
  const busyTill = (sid: string) => { const b = busyOf(sid).filter((x) => x.start < start + minutes && start < x.end).sort((x, y) => y.end - x.end)[0]; return b?.end; };
  const techs = desk.staff.filter((s) => s.role === "tech");
  const need = skillsNeeded(svcs.map((x) => ({ name: x.name, cat: desk.services.find((d) => d.id === x.serviceId)?.cat })));
  const fits = (have: string[] | undefined) => need.every((k) => (have ?? []).includes(k));
  // Free + clocked in + good fit first. Facts only: the desk decides.
  const who = [...techs].filter((s) => !tq || s.name.toLowerCase().includes(tq.toLowerCase()))
    .sort((a, b) => Number(b.clockedIn) - Number(a.clockedIn) || Number(isFree(busyOf(b.id), start, start + minutes)) - Number(isFree(busyOf(a.id), start, start + minutes)) || Number(fits(b.skills)) - Number(fits(a.skills)));
  // A typed start time that can't be read blocks Book (never save at the old time by mistake).
  const typedBad = tText !== null && parseTime(tText) === null;
  const hasClient = phoneOk(phone) || hidden || !!name.trim();
  const ok = hasClient && svcs.length > 0 && !typedBad;

  const add = (s: { id?: string; name: string; minutes: number; cents: number }) => {
    setSvcs((x) => [...x, { serviceId: s.id, name: s.name, minutes: s.minutes, cents: s.cents }]);
    if (hasClient && !wide) setClientOpen(false); // client done: fold it to one line, the menu moves up
  };
  const book = () => {
    const typed: number | null = tText === null ? start : parseTime(tText);
    if (typed === null) { setTErr(true); return; }
    const days = rep ? repeatDays(day, rep.every, rep.times) : [day];
    const rule = rep ? { id: crypto.randomUUID(), everyWeeks: rep.every, times: rep.times } : undefined;
    const client = hidden ? { id: draft.client!.id, name: name.trim() || found?.name || "", phone }
      : { name: name.trim() || found?.name || "", phone: phoneOk(phone) ? e164(phone) : "" };
    for (const d of days) {
      putAppt({ id: crypto.randomUUID(), salonId: desk.salonId, start: at(d, typed), end: at(d, typed + minutes), staffId: staffId ?? null,
        client, services: svcs, status: "booked", source, note, repeat: rule, repeatRuleId: rule?.id, updatedAt: "" });
    }
    const old = draft.replaces ? all.find((x) => x.id === draft.replaces!.id) ?? draft.replaces : undefined;
    if (old) putAppt({ ...old, status: "canceled", note: [old.note, t("rebookedLater")].filter(Boolean).join(" · "), updatedAt: "" });
    onBooked(days.length, client.name || (hidden ? phone : fmtPhone(client.phone)));
  };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dayIn = (n: number) => { const d = new Date(today); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const dayLbl = (k: string) => new Date(at(k, 0)).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const dayWord = day === dayIn(0) ? t("today") : day === dayIn(1) ? t("b2_tomorrow") : dayLbl(day);
  const techName = staffId ? desk.staff.find((x) => x.id === staffId)?.name : undefined;
  const svcLine = svcs.length ? `${t("b2_sum", { n: svcs.length, min: minutes })} · ${formatCents(totalCents)}` : undefined;

  const custom = !powers.custom ? null : !cx ? <button type="button" className="bk-cxbtn" onClick={() => setCx(true)} data-testid="cx-open">{t("b2_custom")}</button>
    : <CustomService desk={desk} cats={cats} cat0={cats[0] ?? ""} onAdd={add} onClose={() => setCx(false)} onMenuChanged={onMenuChanged} />;
  const fromSeg = powers.source && <div className="seg bk-from" role="group" aria-label={t("from")}>{FROM.map(([s, k]) => <button key={s} type="button" className={source === s ? "on" : ""} aria-pressed={source === s} onClick={() => setSource(s)}>{t(k)}</button>)}</div>;
  const clientStep = clientOpen || wide
    ? <BkStep n={1} done={hasClient} title={t("bk_client")} value={hasClient ? (name.trim() || phone) : undefined} sref={spy.sref("client")} k="client" data-testid="sec-client">
        {fromSeg}
        <div className="bk-two">
          <input ref={phoneBox} className="inp" inputMode="tel" placeholder={t("phoneFirst")} aria-label={t("phone")} value={phone} onChange={(e) => setPhone(fmtPhone(e.target.value))} data-testid="book-phone" />
          <input className="inp" placeholder={t("name")} aria-label={t("name")} value={name} onChange={(e) => setName(e.target.value)} data-testid="book-name" />
        </div>
        {found && <div className="cap fade bk-found-c">{t("usually", { name: found.name, n: found.visits })}{found.last_services ? `: ${found.last_services}` : ""}{found.notes ? ` · ${found.notes}` : ""}</div>}
      </BkStep>
    : <BkStep n={1} done={hasClient} title={t("bk_client")} value={name.trim() || phone || t(SOURCE_KIND_KEY[sourceKind(source)])} edit={t("bk_edit")} onEdit={() => setClientOpen(true)} sref={spy.sref("client")} k="client" data-testid="sec-client" />;
  const svcStep = <BkStep n={2} done={svcs.length > 0} title={t("bk_services")} value={svcLine} sref={spy.sref("service")} k="service" data-testid="sec-service">
    <ServicePicker services={desk.services} count={(id) => svcs.filter((x) => x.serviceId === id).length} onPick={add} wide={wide} usualIds={usualIds} first={first}
      picked={svcs} onRemove={(i) => setSvcs(svcs.filter((_, j) => j !== i))} extra={custom} />
  </BkStep>;
  const whenStep = <BkStep n={3} done={!typedBad} title={t("bk_time")} value={`${dayWord} · ${fmtMin(start)} → ${fmtMin(start + minutes)}`} sref={spy.sref("when")} k="when" data-testid="sec-when">
    <WhenFields day={day} setDay={setDay} start={start} setStart={setStart} minutes={minutes} tText={tText} setTText={setTText} tErr={tErr} setTErr={setTErr} />
  </BkStep>;
  const techStep = powers.pickTech && <BkStep n={4} done={!!staffId} title={t("bk_tech")} value={techName ?? t("anyone")} sref={spy.sref("who")} k="who" data-testid="sec-who">
    {need.length > 0 && <span className="cap" data-testid="skill-need">{t("sk_need", { list: need.join(" · ") })}</span>}
    {techs.length > 5 && <input className="inp" placeholder={t("b2_findTech")} aria-label={t("b2_findTech")} value={tq} onChange={(e) => setTq(e.target.value)} />}
    <div className="bk-techs">
      {who.map((s) => { const free = isFree(busyOf(s.id), start, start + minutes), till = busyTill(s.id), off = !s.clockedIn; return (
        <button key={s.id} type="button" className={`bk-tech${staffId === s.id ? " on" : ""}${off ? " off" : ""}`} aria-pressed={staffId === s.id} onClick={() => setStaffId(s.id)} data-testid={`book-staff-${s.name}`}>
          <span className={`av bk-av ${off ? "off" : free ? "free" : "busy"}`}>{s.name[0]}</span>
          <span className="bk-rn"><b>{s.name} <GoodFit have={s.skills} need={need} /></b><span>{off ? t("bk_notIn") : t("headSub", { t: s.turns, a: busyOf(s.id).length })}</span><SkillTags have={s.skills} need={need} /></span>
          <span className={`bk-st ${off ? "off" : free ? "free" : "busy"}`}>{off ? t("bk_off") : free ? t("b2_free") : t("b2_busyTill", { time: fmtMin(till ?? start) })}</span>
        </button>); })}
      <button type="button" className={`bk-tech${!staffId ? " on" : ""}`} aria-pressed={!staffId} onClick={() => setStaffId(undefined)} data-testid="book-anyone">
        <span className="av bk-av">★</span><span className="bk-rn"><b>{t("anyone")}</b><span>{t("bk_anyoneSub")}</span></span></button>
    </div>
    {staffId && !isFree(busyOf(staffId), start, start + minutes) && <div className="cap bk-warn">⚠ {t("overlapWarn")}</div>}
  </BkStep>;
  const repeatChips = powers.repeat && <>
    <div className="bk-chips">
      <Chip on={!rep} onClick={() => setRep(null)}>{t("noRepeat")}</Chip>
      {[2, 3, 4, 6].map((w) => <Chip key={w} on={rep?.every === w} onClick={() => setRep({ every: w, times: rep?.times ?? 6 })}>{t("everyWk", { n: w })}</Chip>)}
    </div>
    {rep && <div className="bk-chips"><span className="cap">{t("times")}</span>
      {[4, 6, 12].map((n) => <Chip key={n} on={rep.times === n} onClick={() => setRep({ ...rep, times: n })}>{n}×</Chip>)}</div>}
  </>;
  const moreStep = (powers.repeat || powers.note) && <MoreFold label={t(powers.repeat ? "bk_more" : "note")} open={more || !!rep} setOpen={setMore}
    summary={rep ? `${t("everyWk", { n: rep.every })} · ${rep.times}×` : note ? t("note") : powers.repeat ? t("noRepeat") : ""}
    repeat={repeatChips || undefined} note={note} setNote={setNote} noteLabel={t("note")} notePh={t("notePh")} />;

  const keys = powers.pickTech ? STEP_KEYS : STEP_KEYS.slice(0, 3);
  const stepper = <BkStepper keys={keys} on={spy.on} onGo={goStep} wide={wide} label={t("newBooking")}
    done={{ client: hasClient, service: svcs.length > 0, when: !typedBad, who: !!staffId }}
    labels={{ client: t("bk_client"), service: t("bk_services"), when: t("bk_time"), who: t("bk_tech") }}
    values={{ client: hasClient ? (name.trim() || phone) : undefined, service: svcs.length ? `${svcs.length} · ${formatCents(totalCents).replace(/\.00$/, "")}` : undefined, when: `${dayWord} ${fmtMin(start)}`, who: techName }} />;
  const longDay = new Date(at(day, 0)).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const techFree = staffId ? isFree(busyOf(staffId), start, start + minutes) : undefined;
  const notYet = <span className="bk-rb-none">{t("bk_notYet")}</span>;
  const readBack = <BkReadBack totalCents={totalCents}>
    <RbRow k="client" label={t("bk_client")} onEdit={() => goStep("client")} body={hasClient ? <><b>{name.trim() || phone}</b><span>{[name.trim() ? phone : "", t(SOURCE_KIND_KEY[sourceKind(source)]), found ? t("bk_visits", { n: found.visits }) : ""].filter(Boolean).join(" · ")}</span></> : notYet} />
    <RbRow k="service" label={t("bk_services")} onEdit={() => goStep("service")} stack={svcs.length > 0} body={svcs.length ? <RbServices services={desk.services} picked={svcs} onRemove={(i) => setSvcs(svcs.filter((_, j) => j !== i))} /> : notYet} />
    <RbRow k="when" label={t("bk_time")} onEdit={() => goStep("when")} body={<><b className="num">{fmtMin(start)} → {fmtMin(start + minutes)}</b><span>{longDay} · {dayWord} · {t("min", { n: minutes })}</span></>} />
    <RbRow k="who" label={t("bk_tech")} onEdit={powers.pickTech ? () => goStep("who") : undefined} body={staffId ? <><b>{techName}</b><span>{techFree ? t("b2_free") : t("b2_busyTill", { time: fmtMin(busyTill(staffId) ?? start) })}</span></> : <><b>{t("anyone")}</b><span>{t("bk_anyoneSub")}</span></>} />
    {(rep || note) && <div className="bk-rb-row"><span className="bk-rb-k">{t("bk_more")}</span><div className="bk-rb-v"><b>{rep ? `${t("everyWk", { n: rep.every })} · ${rep.times}×` : t("noRepeat")}</b>{note && <span>{note}</span>}</div></div>}
  </BkReadBack>;

  const sumLine = [svcs.length ? t("b2_sum", { n: svcs.length, min: minutes }) : t("b2_noSvc"), `${dayWord} ${fmtMin(start)}`, techName].filter(Boolean).join(" · ");
  const bookLabel = !svcs.length ? t("bk_needSvc") : !hasClient ? t("bk_needClient") : rep ? t("bookTimes", { n: rep.times }) : first ? t("bk_bookName", { name: first }) : t("bookIt");
  const footer = <BookFoot wide={wide} peek={peek} setPeek={setPeek} readBack={readBack} sumLine={sumLine} totalCents={totalCents}
    button={<Button variant="primary" block disabled={!ok} onClick={book} data-testid="book-save">{bookLabel}</Button>}
    note={first ? t("bk_textNote", { name: first }) : t("textNote")} />;

  return (
    <Drawer title={t("newBooking")} onClose={onClose} footer={footer} className={wide ? "bk-wide" : "bk-narrow"}>
      {wide ? <div className="bk-c">
        <div className="bk-pane">{stepper}{clientStep}{svcStep}{whenStep}{techStep}{moreStep}</div>
        <div className="bk-pane bk-ticket">{readBack}</div>
      </div> : <>{stepper}{clientStep}{svcStep}{whenStep}{techStep}{moreStep}</>}
    </Drawer>
  );
}

export function DetailsDrawer({ desk, a, onClose, say }: { desk: Desk; a: Appt; onClose: () => void; say: (s: string, undo?: () => void) => void }) {
  const t = useTranslations("calendar");
  const tc = useTranslations("checkin");
  const router = useRouter();
  // T5 (DESIGN.md): a booking or break is never cancelled by one stray tap: it sits apart from Confirm and asks first.
  const [askCancel, setAskCancel] = useState(false);
  const contact = useContactSettings(desk.salonId, desk.mode === "demo");
  const [reachErr, setReachErr] = useState("");
  const [editing, setEditing] = useState(false);
  const { lang } = useLang();
  const st = statusOf(a);
  const staff = desk.staff.find((s) => s.id === a.staffId);
  const set = (status: Appt["status"], msg: string) => { const before = { ...a }; putAppt({ ...a, status }); say(msg, () => putAppt(before)); onClose(); };
  const checkIn = () => {
    const id = ticketFor(desk, a, a.staffId ?? null);
    putAppt({ ...a, status: "arrived", ticketId: id });
    router.push(withFrom(`/checkout/${id}`));
  };
  const here = isHere(a);
  const canHere = (st === "booked" || st === "confirmed") && !here && a.source !== "kiosk" && a.source !== "walk_in";
  const markHere = () => { const before = { ...a }; putAppt({ ...a, arrivedAt: new Date().toISOString() }); const name = a.client?.name || t("walkIn");
    say(staff ? tc("hereTold", { name, tech: staff.name }) : t("hereMsg", { name }), () => putAppt(before)); onClose(); };
  const hereMin = here ? Math.max(0, Math.round((Date.now() - new Date(a.arrivedAt!).getTime()) / 60_000)) : 0;
  const sm = minutesOf(a.start), em = minutesOf(a.end);
  if (isBlocked(a)) return (
    <Drawer title={t("brk")} onClose={onClose} footer={<Button className="ad-danger" onClick={() => setAskCancel(true)} data-testid="break-remove">{t("brkRemove")}</Button>}>
      <div className="group">
        <div className="row"><span className="grow cap">{t("when")}</span><b className="num">{fmtMin(sm)} – {fmtMin(em)}</b></div>
        <div className="row"><span className="grow cap">{t("with")}</span><b>{staff?.name ?? t("anyone")}</b></div>
      </div>
      <div className="cap">{t("brkWhy")}</div>
      {askCancel && <Dialog title={t("brkAsk", { time: fmtMin(sm) })} onClose={() => setAskCancel(false)} testId="cancel-ask"
        footer={<><Button onClick={() => setAskCancel(false)} data-testid="cancel-keep">{t("brkKeep")}</Button><Button variant="primary" className="ad-danger-yes" onClick={() => set("canceled", t("brkRemoved"))} data-testid="cancel-yes">{t("brkYes")}</Button></>} />}
    </Drawer>
  );
  const total = a.services.reduce((x, s) => x + s.cents, 0);
  // Only the owner sees a client's full phone; everyone else sees the last 4 (Oliver, Nov 26).
  const acting = getActing();
  const viewer = acting?.role ?? desk.me.role;
  const demo = desk.mode === "demo";
  const phone = a.client?.phone ?? "";
  // This device only has ••7011 (owner-only phones): ask the server for the number at tap time (role checked + logged).
  const reach = (way: "call" | "text", body?: string) => (e: React.MouseEvent) => {
    if (!isMasked(phone)) { logContact({ salonId: desk.salonId, clientId: a.client?.id, apptId: a.id, way, by: acting?.membership_id, demo }); return; }
    e.preventDefault(); setReachErr("");
    void dialFor({ salonId: desk.salonId, clientId: a.client?.id, apptId: a.id, way, by: acting?.membership_id })
      .then((n) => { if (!n) throw new Error("no number"); window.location.href = way === "call" ? telHref(n) : smsHref(n, body ?? ""); })
      .catch(() => setReachErr(navigator.onLine ? t("adReachErr") : t("adReachOffline")));
  };
  const reminder = reminderBody({ first: (a.client?.name ?? "").split(" ")[0], salon: desk.salonName,
    when: `${new Date(a.start).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US", { weekday: "short", month: "short", day: "numeric" })} ${lang === "vi" ? "lúc" : "at"} ${fmtMin(sm)}` }, lang === "vi" ? "vi" : "en");
  const len = em - sm;
  const lenTxt = len >= 60 ? `${Math.floor(len / 60)}h${len % 60 ? ` ${t("min", { n: len % 60 })}` : ""}` : t("min", { n: len });
  // Ready to pay (Dec 14): the tech tapped Finish on their phone = its own step, and the main button becomes Charge $X.
  const fin = finishedOf(a);
  const due = dueOf(a);
  const finTime = fin ? new Date(fin.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "";
  const STEPS = ["booked", "confirmed", "here", "chair", "ready", "paid"] as const;
  const step = st === "done" ? 5 : fin ? 4 : st === "arrived" ? 3 : here ? 2 : st === "confirmed" ? 1 : st === "booked" ? 0 : -1;
  const pre = st === "booked" || st === "confirmed";
  return (
    <Drawer title={a.client?.name || t("walkIn")} onClose={onClose} footer={<div className="ad-acts">
      {(pre || st === "arrived") && <span className="eyebrow">{t("adNext")}</span>}
      {fin && a.ticketId && <div className="ad-two">
        <button type="button" className="ad-big primary" onClick={() => router.push(`/checkout/${a.ticketId}?pay=1`)} data-testid="charge-btn">
          <b className="num">{t("chargeAmt", { amt: formatCents(due) })}</b><span>{t("chargeHint", { name: fin.by || t("theTech"), time: finTime })}</span>
        </button>
      </div>}
      {(pre || st === "arrived") && !fin && <div className="ad-two">
        {canHere && <button type="button" className="ad-big primary" onClick={markHere} data-testid="here-btn"><b>{t("hereBtn")}</b><span>{t("hereHint")}</span></button>}
        <button type="button" className={`ad-big${canHere ? "" : " primary"}`} onClick={checkIn} data-testid="check-in">
          <b>{st === "arrived" ? t("openTicket") : t("startService")}</b><span>{st === "arrived" ? t("openHint") : t("startHint")}</span>
        </button>
      </div>}
      {st === "done" && a.ticketId && <Button block onClick={() => router.push(withFrom(`/checkout/${a.ticketId}`))}>{t("openTicket")}</Button>}
      {pre && <div className="ad-row">
        {st === "booked" && <button type="button" className="ad-tile" onClick={() => set("confirmed", t("confirmedMsg"))} data-testid="confirm">
          <svg viewBox="0 0 24 24" aria-hidden="true" style={{ stroke: "var(--jade)" }}><polyline points="20 6 9 17 4 12" /></svg>{t("confirm")}</button>}
        <button type="button" className="ad-tile" onClick={() => set("no_show", t("noShowMsg"))}>
          <svg viewBox="0 0 24 24" aria-hidden="true" style={{ stroke: "var(--orange)" }}><circle cx="12" cy="12" r="9" /><line x1="6" y1="6" x2="18" y2="18" /></svg>{t("noShow")}</button>
      </div>}
      {pre && <div className="ad-cancel-row"><Button size="sm" className="ad-danger" onClick={() => setAskCancel(true)} data-testid="cancel-appt">{t("cancel")}</Button></div>}
      {(st === "canceled" || st === "no_show") && <Button block onClick={() => set("booked", t("restoredMsg"))}>{t("restore")}</Button>}
      {st !== "done" && !fin && <span className="ad-note">{t("actsNote")}</span>}
    </div>}>
      <div className="ad-hero">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span className={`tag ${fin ? "ad-ready" : st === "confirmed" || st === "arrived" || here ? "jade" : st === "booked" ? "warn" : ""}`} data-testid="appt-status">{fin ? t("st_ready") : here ? t("hereTag", { min: hereMin }) : t(`st_${st}`)}</span>
          <span className="cap">{t(SOURCE_KIND_KEY[sourceKind(a.source)])}</span>
          {a.repeatRuleId && <span className="tag">{t("repeats")}</span>}
        </div>
        <div className="ad-time num">{fmtMin(sm)}</div>
        <div className="cap ad-sub">{t("adUntil", { date: new Date(a.start).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }), len: lenTxt, end: fmtMin(em) })} · {staff?.name ?? t("anyone")}</div>
        {here && <ToldLine a={a} live={desk.mode !== "demo"} salonId={desk.salonId} />}
        {fin && <div className="ad-fin" data-testid="ready-line"><EventIcon kind="fin" size="sm" /><span>{t("finLine", { name: fin.by || t("theTech"), time: finTime })}</span></div>}
        {step >= 0 && <ol className="ad-steps" aria-label={t(`st_${st}`)}>
          {STEPS.map((k, i) => <li key={k} className={i < step ? "done" : i === step ? "now" : ""} aria-current={i === step ? "step" : undefined}><i />{t(`adStep_${k}`)}</li>)}
        </ol>}
        <div className="ad-who">
          {phone ? seesFullPhone(viewer) && !isMasked(phone)
            ? <span className="num" data-testid="appt-phone">{fmtPhone(phone)} <span className="tag">{t("adOwnerOnly")}</span></span>
            : <span className="num cap" data-testid="appt-phone">{t("adPhone", { last4: last4(phone) })}</span>
            : <span className="cap">—</span>}
          {a.client?.id && <a href={`/clients/${a.client.id}`} className="btn sm">{t("profile")} ›</a>}
        </div>
        {phone && (canContact(contact, viewer, "call") || canContact(contact, viewer, "text")) && <div className="ad-reach">
          {/* Reach the client without seeing the number (only the owner sees it); every tap is logged. */}
          {canContact(contact, viewer, "call") && <a className="ad-reach-btn" href={isMasked(phone) ? "#" : telHref(phone)} data-testid="appt-call" onClick={reach("call")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" /></svg>{t("adCall")}</a>}
          {canContact(contact, viewer, "text") && <a className="ad-reach-btn" data-testid="appt-text"
            href={isMasked(phone) ? "#" : smsHref(phone, reminder)} onClick={reach("text", reminder)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v12H8l-4 4z" /></svg>{t("adText")}</a>}
        </div>}
        {reachErr && <div className="hint err" data-testid="appt-reach-err">{reachErr}</div>}
      </div>
      {a.client?.care && <div className="card cl-care"><b>▲ {t("care")}</b></div>}
      {editing && <EditServices desk={desk} a={a} say={say} onDone={() => setEditing(false)} />}
      {!editing && a.services.length > 0 && <>
        <ListCard title={<span className="ad-svc-h">{t("adServices", { n: a.services.length })}
          {canEditServices(a) && <button type="button" className="ad-link" data-testid="svc-edit-open" onClick={() => setEditing(true)}>{t("svcEdit")}</button>}</span>}>
          {a.services.map((s, i) => <ListRow key={i} className="ad-svc" title={s.name} meta={t("min", { n: s.minutes })} value={formatCents(s.cents)} />)}
          <ListRow kind="total" className="ad-total" title={t("totalPreTip")} value={<span data-testid="appt-total">{formatCents(total)}</span>} />
        </ListCard>
      </>}
      <ClientFacts desk={desk} client={a.client} line />
      {a.note && <div className="cap" style={{ background: "#F5F5F7", borderRadius: 8, padding: "6px 8px" }}>{a.note}</div>}
      <div className="cap">{t("dragHint")}</div>
      {a.client?.textsOk === false && <div className="cap">{t("noTexts")}</div>}
      {askCancel && <Dialog title={t("cancelAsk", { name: a.client?.name || t("walkIn"), time: fmtMin(sm) })} onClose={() => setAskCancel(false)} testId="cancel-ask" help={t("actsNote")}
        footer={<><Button onClick={() => setAskCancel(false)} data-testid="cancel-keep">{t("cancelKeep")}</Button><Button variant="primary" className="ad-danger-yes" onClick={() => set("canceled", t("canceledMsg"))} data-testid="cancel-yes">{t("cancelYes")}</Button></>} />}
    </Drawer>
  );
}

/** Under a checked-in booking: did the tech get the alert, and did they tap Got it? (Check-in alerts, Dec 13.) */
function ToldLine({ a, live, salonId }: { a: Appt; live: boolean; salonId: string }) {
  const t = useTranslations("checkin");
  const told = useTold(salonId, live)[a.id];
  const mine = techTold(told, a.staffId);
  const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const others = (told ?? []).filter((x) => x !== mine).map((x) => x.name);
  return (
    <div className="ci-told" data-testid="told-line">
      {!a.staffId ? <span className="cap">{t("toldAnyone")}</span>
        : !mine ? <span className="cap">{t("toldOff")}</span>
        : <><StatusIcon tone={mine.seenAt ? "good" : "watch"} /><span>{mine.seenAt ? t("toldSeen", { name: mine.name, time: time(mine.seenAt) }) : t("toldWaiting", { name: mine.name, time: time(mine.at) })}</span></>}
      {others.length > 0 && <span className="cap">{t("toldAlso", { names: others.join(", ") })}</span>}
    </div>
  );
}
