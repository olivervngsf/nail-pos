"use client";
// Tech books her own clients on her own phone. Booking board StaffBook S1–S6: my day (own bookings only), who is it for
// (my regulars or a new phone), service, only my own free times, check, booked + undo. The server re-checks the time
// under a lock (staff_book), so nothing double-books; it needs a connection for that.
// Dec 12 (Oliver): tap one of my bookings → change time / service or cancel it (staff_appt_change / staff_appt_cancel).
// The owner turns each power on/off in Settings → Roles (tech.book / tech.edit / tech.cancel); a paid ticket is always
// locked for the tech ("Paid. Ask the owner to change it."). The database checks all of it; the screen only explains.
import { markMine } from "@/app/t/TechNews";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Banner, Button, PhoneBar, SyncPill } from "@/components/kit";
import { SMS_ON, e164, isSignedIn, myMemberships, rpc, type Membership, type Role } from "@/lib/auth";
import { can, useRolePerms } from "@/lib/roles";
import { getSupabase } from "@/lib/supabase/client";
import { DEMO_DESK } from "@/lib/desk";
import { formatCents } from "@/lib/money";
import { defaultHours, fmtPhone, phoneOk, toMin } from "@/lib/onboarding/data";
import { allAppts, pullAppts, putAppt, useAppts, type Appt } from "@/lib/booking/appts";
import { addDays, at, dayKey, fmtMin, freeStarts, fromDayKey, minutesOf } from "@/lib/booking/grid";
import { setLive } from "@/lib/checkout/store";
import { TechTabs } from "../tech";
import { lockOf } from "@/lib/booking/techday";
import { sayOnCalendar } from "../data";
import { DEFAULT_GAP, rebookPlan } from "@/lib/booking/myClients";

type Me = { salonId: string; salonName: string; id: string; name: string; role: Role; live: boolean };
// ids = several services booked together (Rebook: same services as last time).
type Svc = { id: string; name: string; minutes: number; cents: number; ids?: string[] };
type Regular = { id?: string; name: string; phone: string; visits: number; service?: string | null; serviceId?: string | null };
type Step = "detail" | "client" | "service" | "time" | "review" | "done";
// Back from the first step (or a booking's details) = My calendar, where booking starts since PR 3 (Dec 14).
const BACK: Partial<Record<Step, Step | "cal">> = { detail: "cal", client: "cal", service: "client", time: "service", review: "time" };
const LOCK_KEY = { paid: "lockPaid", started: "lockStarted", off: "lockOff" } as const;

export default function StaffBookPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!SMS_ON) { setLive(false); const k = DEMO_DESK.staff[0]; setMe({ salonId: DEMO_DESK.salonId, salonName: DEMO_DESK.salonName, id: k.id, name: k.name, role: "tech", live: false }); return; }
    void (async () => {
      try {
        if (!(await isSignedIn())) return router.replace("/login");
        const list: Membership[] = await myMemberships();
        const m = list.find((x) => x.role === "tech") ?? list[0];
        if (!m) return router.replace("/setup");
        setLive(true);
        setMe({ salonId: m.salon_id, salonName: m.salon_name, id: m.membership_id, name: m.display_name, role: m.role, live: true });
      } catch (e) { setErr((e as Error).message); }
    })();
  }, [router]);
  if (err) return <div className="phone tk-phone"><PhoneBar title="PolishOS" /><div className="pbody"><p className="hint err">{err}</p></div></div>;
  if (!me) return <div className="phone tk-phone" aria-busy="true" />;
  return <Book me={me} />;
}

function Book({ me }: { me: Me }) {
  const t = useTranslations("staffBook");
  const router = useRouter();
  const today = dayKey(new Date());
  const from = useMemo(() => at(today, 0), [today]);
  const to = useMemo(() => at(dayKey(addDays(new Date(), 14)), 0), []);
  const all = useAppts(me.salonId, from, to);
  const perms = useRolePerms(me.live ? me.salonId : "demo", !me.live); // test copy: same device copy the Roles page saves ("demo")
  const mayBook = can(perms, me.role, "tech.book", me.id);
  const mayEdit = can(perms, me.role, "tech.edit", me.id);
  const mayCancel = can(perms, me.role, "tech.cancel", me.id);
  useEffect(() => { void pullAppts(me.salonId, from, to).catch(() => {}); }, [me.salonId, from, to]);

  const [services, setServices] = useState<Svc[]>([]);
  const [regulars, setRegulars] = useState<Regular[]>([]);
  useEffect(() => {
    if (!me.live) {
      setServices(DEMO_DESK.services.map((s) => ({ id: s.id, name: s.name, minutes: s.minutes, cents: s.cents })));
      const seen = new Map<string, Regular>();
      for (const a of allAppts()) if (a.client?.phone && !seen.has(a.client.phone)) seen.set(a.client.phone, { name: a.client.name, phone: a.client.phone, visits: 1, service: a.services[0]?.name });
      setRegulars([...seen.values()].slice(0, 6));
      return;
    }
    void getSupabase()?.from("services").select("id,name,minutes,price_cents").eq("salon_id", me.salonId).is("archived_at", null).order("sort")
      .then(({ data }) => setServices((data ?? []).map((s) => ({ id: s.id, name: s.name, minutes: s.minutes, cents: Number(s.price_cents) }))));
    void rpc<Regular[]>("my_regulars", { p_salon: me.salonId }).then(setRegulars).catch(() => {});
  }, [me]);

  const [step, setStep] = useState<Step>("client");
  // id = one of my clients (regulars / Rebook / My clients): booked by id, the phone stays hidden (••last 4).
  const [client, setClient] = useState<{ id?: string; name: string; phone: string } | null>(null);
  const [rebook, setRebook] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [newName, setNewName] = useState("");
  const [svc, setSvc] = useState<Svc | null>(null);
  const [day, setDay] = useState(today);
  // 2 weeks of days, longer when a Rebook suggestion lands further out (a week past it).
  const span = Math.max(14, Math.round((fromDayKey(day).getTime() - fromDayKey(today).getTime()) / 86400000) + 8);
  const days = useMemo(() => Array.from({ length: span }, (_, i) => dayKey(addDays(new Date(), i))), [span]);
  const [slots, setSlots] = useState<number[] | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [lastId, setLastId] = useState<string | null>(null);
  // Changing one of my bookings: which one (null = a new booking), and the cancel question.
  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [wantMin, setWantMin] = useState<number | null>(null);
  const opened = openId ? all.find((a) => a.id === openId) ?? allAppts().find((a) => a.id === openId) ?? null : null;
  // Opened from My calendar: /t/book?open=<id> (and &cancel=1 = straight to the "are you sure"), or a new booking
  // from + Book (?d=day) / a free slot (?d=day&m=minutes: that time is picked when it is still free).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const id = q.get("open");
    const d = q.get("d"), m = q.get("m");
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today) setDay(d);
    if (m && /^\d+$/.test(m)) setWantMin(Number(m));
    if (!id) return;
    setOpenId(id); setAsking(q.get("cancel") === "1"); setStep("detail");
  }, [today]);
  // Rebook (PR 4): /t/book?client=<id>&name=&svc=<ids>&d=&m= (My clients) or ?rebook=<booking id> (after Finish / Paid:
  // same client + services, same weekday + time in 3 weeks). Opens on the time step with the suggested time picked.
  useEffect(() => {
    if (!services.length) return;
    const q = new URLSearchParams(window.location.search);
    let cid = q.get("client"), name = q.get("name") ?? "", ids = (q.get("svc") ?? "").split(",").filter(Boolean);
    const from = q.get("rebook");
    if (from) {
      const a = allAppts().find((x) => x.id === from);
      if (!a) return;
      cid = a.client?.id ?? null; name = a.client?.name ?? "";
      ids = a.services.map((x) => x.serviceId).filter(Boolean) as string[];
      const plan = rebookPlan(new Date(a.start), DEFAULT_GAP);
      setDay(plan.day); setWantMin(plan.minute);
      if (!cid && a.client?.phone) { setClient({ name, phone: a.client.phone }); }
    }
    if (!cid && !from) return;
    if (cid) setClient({ id: cid, name, phone: "" });
    const picked = ids.map((x) => services.find((sv) => sv.id === x)).filter(Boolean) as Svc[];
    setRebook(true);
    if (!picked.length) { setStep("service"); return; }
    setSvc(picked.length === 1 ? picked[0] : { id: "rebook", ids: picked.map((x) => x.id), name: picked.map((x) => x.name).join(" + "),
      minutes: picked.reduce((x, y) => x + y.minutes, 0), cents: picked.reduce((x, y) => x + y.cents, 0) });
    setStep("time");
  }, [services]);
  const [fromHome] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("from") === "home");
  // Opened from Home (?from=home) = back to Home (DESIGN.md F3), else the Calendar on that day.
  const toCal = (d = day) => router.push(fromHome ? "/t" : `/t/schedule?d=${d}`);

  const when = (d: string, m: number) => `${fromDayKey(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · ${fmtMin(m)}`;

  const loadSlots = useCallback(async () => {
    if (!svc) return;
    setSlots(null);
    if (me.live) {
      try { const list = await rpc<number[]>("my_slots", { p_salon: me.salonId, p_day: day, p_minutes: svc.minutes, p_skip: editId }); setSlots(list); pickWanted(list); } catch { setSlots([]); setMsg(t("offline")); }
      return;
    }
    const h = defaultHours()[(fromDayKey(day).getDay() + 6) % 7];
    const busyList = allAppts().filter((a) => a.id !== editId && a.staffId === me.id && a.status !== "canceled" && a.status !== "no_show" && dayKey(new Date(a.start)) === day)
      .map((a) => ({ id: a.id, start: minutesOf(a.start), end: minutesOf(a.end) }));
    const now = new Date();
    const list = h.on ? freeStarts(busyList, toMin(h.open), toMin(h.close), svc.minutes, day === today ? now.getHours() * 60 + now.getMinutes() : 0) : [];
    setSlots(list); pickWanted(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svc, me, day, today, t, editId]);
  // The free slot tapped on the calendar: picked for the tech once, if that time still fits this service.
  const pickWanted = (list: number[]) => { if (wantMin !== null && list.includes(wantMin)) { setSlot(wantMin); setWantMin(null); } };
  useEffect(() => { if (step === "time") void loadSlots(); }, [step, loadSlots]);

  const reasonMsg = (r?: string) => (r === "paid" || r === "started" || r === "off" ? t(LOCK_KEY[r]) : r === "gone" ? t("gone") : t("taken"));
  const saveChange = async () => {
    const a = opened;
    if (!a || !client || !svc || slot === null) return;
    setBusy(true); setMsg("");
    // Only send services when the tech picked a different one (a booking with 2 services keeps both otherwise).
    const same = a.services.length === 1 ? a.services[0].serviceId === svc.id || a.services[0].name === svc.name : svc.id === "keep";
    try {
      if (me.live) {
        markMine(a.id);
        const r = await rpc<{ ok: boolean; reason?: string }>("staff_appt_change", { p: { id: a.id, day, start: slot, ...(same ? {} : { serviceIds: [svc.id] }) } });
        if (!r.ok) { setMsg(reasonMsg(r.reason)); if (r.reason === "taken") { setSlot(null); setStep("time"); } setBusy(false); return; }
        await pullAppts(me.salonId, from, to).catch(() => {});
      } else {
        putAppt({ ...a, start: at(day, slot), end: at(day, slot + svc.minutes), services: same ? a.services : [{ serviceId: svc.id, name: svc.name, minutes: svc.minutes, cents: svc.cents }] });
      }
      sayOnCalendar(t("changedToast", { name: client.name.split(" ")[0], when: when(day, slot) }));
      toCal(day);
    } catch { setMsg(t("offline")); }
    setBusy(false);
  };
  const cancelOne = async () => {
    const a = opened;
    if (!a) return;
    setBusy(true); setMsg("");
    try {
      if (me.live) {
        markMine(a.id);
        const r = await rpc<{ ok: boolean; reason?: string }>("staff_appt_cancel", { p_id: a.id });
        if (!r.ok) { setMsg(reasonMsg(r.reason)); setAsking(false); setBusy(false); return; }
        await pullAppts(me.salonId, from, to).catch(() => {});
      } else putAppt({ ...a, status: "canceled" });
      sayOnCalendar(t("canceledToast", { name: (a.client?.name || "—").split(" ")[0], when: when(dayKey(new Date(a.start)), minutesOf(a.start)) }));
      toCal(dayKey(new Date(a.start)));
    } catch { setMsg(t("offline")); }
    setBusy(false);
  };
  const startChange = (a: Appt) => {
    setEditId(a.id);
    setClient({ name: a.client?.name || "—", phone: a.client?.phone || "" });
    const one = a.services.length === 1 ? services.find((s) => s.id === a.services[0].serviceId || s.name === a.services[0].name) : undefined;
    const mins = Math.round((new Date(a.end).getTime() - new Date(a.start).getTime()) / 60000);
    setSvc(one ?? { id: "keep", name: a.services.map((s) => s.name).join(" + ") || "—", minutes: mins, cents: a.services.reduce((x, s) => x + s.cents, 0) });
    setDay(dayKey(new Date(a.start))); setSlot(null); setMsg("");
    setStep("service");
  };
  const book = async () => {
    if (!client || !svc || slot === null) return;
    setBusy(true); setMsg("");
    const id = crypto.randomUUID();
    try {
      if (me.live) {
        markMine(id);
        const who = client.id ? { clientId: client.id } : { phone: client.phone };
        const r = await rpc<{ ok: boolean; reason?: string }>("staff_book", { p: { id, salonId: me.salonId, ...who, name: client.name, serviceIds: svc.ids ?? [svc.id], day, start: slot, ...(rebook ? { rebook: true } : {}) } });
        if (!r.ok) { setMsg(reasonMsg(r.reason)); if (r.reason !== "off") { setSlot(null); setStep("time"); } setBusy(false); return; }
        await pullAppts(me.salonId, from, to).catch(() => {});
      } else {
        const list = (svc.ids ?? [svc.id]).map((x) => services.find((sv) => sv.id === x) ?? svc);
        putAppt({ id, salonId: me.salonId, start: at(day, slot), end: at(day, slot + svc.minutes), staffId: me.id, client: { id: client.id, name: client.name, phone: client.phone },
          services: list.map((x) => ({ serviceId: x.id, name: x.name, minutes: x.minutes, cents: x.cents })), status: "booked", source: "staff_phone", note: "", updatedAt: "" });
      }
      setLastId(id);
      setStep("done");
    } catch { setMsg(t("offline")); }
    setBusy(false);
  };
  const finish = () => {
    if (client && slot !== null && lastId) sayOnCalendar(t("bookedToast", { name: client.name.split(" ")[0], when: when(day, slot) }), lastId);
    toCal(day);
  };

  const order: Step[] = editId ? ["service", "time", "review"] : ["client", "service", "time", "review"];
  const n = order.indexOf(step);
  const title = step === "detail" ? t("detail") : editId ? t("changeTitle") : t("newBooking");
  const backTo = editId && step === "service" ? "detail" : BACK[step];
  const goBack = () => {
    if (backTo === "cal") return toCal(opened ? dayKey(new Date(opened.start)) : day);
    if (backTo === "detail") { setEditId(null); setClient(null); setSvc(null); setSlot(null); setMsg(""); }
    if (backTo) setStep(backTo);
  };
  return (
    <div className="phone tk-phone">
      <PhoneBar title={<span>{title}{n >= 0 && <span className="cap"> · {t("step", { n: n + 1, total: order.length })}</span>}</span>}
        left={backTo ? <button type="button" className="btn ghost" data-testid="sb-back" onClick={goBack}>{t("back")}</button> : undefined}
        right={<SyncPill />} />
      <div className="pbody in">
        {!me.live && <div className="demo">{t("demo")}</div>}

        {step === "detail" && opened && (() => {
          const lock = lockOf(opened);
          const d = dayKey(new Date(opened.start));
          const w = when(d, minutesOf(opened.start));
          const name = opened.client?.name || "—";
          const canChange = !lock && mayEdit;
          const canCancel = !lock && mayCancel;
          const why = lock ? t(LOCK_KEY[lock]) : !mayEdit && !mayCancel ? t("lockOff") : "";
          return <div className="bw-stack" data-testid="sb-detail">
            <div className="group">
              <div className="opt"><span className="cap bw-grow">{t("client")}</span><b>{name}</b></div>
              <div className="opt"><span className="cap bw-grow">{t("service")}</span><b>{opened.services.map((s) => s.name).join(" + ") || "—"}</b></div>
              <div className="opt"><span className="cap bw-grow">{t("whenL")}</span><b>{w}</b></div>
              <div className="opt"><span className="cap bw-grow">{t("price")}</span><b className="num">{formatCents(opened.services.reduce((x, s) => x + s.cents, 0))}</b></div>
            </div>
            {why && <Banner tone="info" title={why} data-testid="sb-lock" />}
            {msg && <p className="hint err" role="alert">{msg}</p>}
            {canChange && <Button variant="primary" block data-testid="sb-change" onClick={() => startChange(opened)}>{t("change")}</Button>}
            {canCancel && !asking && <Button block className="sb-danger" data-testid="sb-cancel" onClick={() => setAsking(true)}>{t("cancelBtn")}</Button>}
            {canCancel && asking && <div className="card pad sb-ask" role="alertdialog" aria-label={t("cancelAsk", { name, when: w })}>
              <b>{t("cancelAsk", { name, when: w })}</b>
              <div className="sb-ask-row">
                <Button block onClick={() => setAsking(false)}>{t("keep")}</Button>
                <Button block className="sb-danger-fill" disabled={busy} data-testid="sb-cancel-yes" onClick={() => void cancelOne()}>{t("cancelYes")}</Button>
              </div>
            </div>}
            {!lock && (mayEdit !== mayCancel) && <p className="cap">{t("lockOff")}</p>}
          </div>;
        })()}

        {step === "client" && !mayBook && <><Banner tone="info" title={t("bookOff")} data-testid="sb-book-off" />
          <Button block onClick={() => toCal()}>{fromHome ? t("backHome") : t("backCal")}</Button></>}

        {step === "client" && mayBook && <>
          <h2 className="h2">{t("whoFor")}</h2>
          {regulars.length > 0 && <><div className="eyebrow">{t("regulars")}</div>
            <div className="group">{regulars.map((r) => (
              <button key={r.phone} type="button" className="opt" data-testid="sb-regular" onClick={() => {
                setClient(r.id ? { id: r.id, name: r.name, phone: "" } : { name: r.name, phone: r.phone });
                const usual = services.find((s) => s.id === r.serviceId || s.name === r.service);
                if (usual) setSvc(usual);
                setStep("service");
              }}><span className="av">{r.name[0]}</span><span className="bw-grow"><b>{r.name}</b><span className="cap">{[r.service, r.visits > 1 ? t("visits", { n: r.visits }) : null].filter(Boolean).join(" · ")}</span></span><span className="cap">›</span></button>))}
            </div></>}
          <div className="eyebrow">{t("newClient")}</div>
          <input className="inp num" inputMode="tel" aria-label={t("phone")} placeholder={t("phone")} value={newPhone} onChange={(e) => setNewPhone(fmtPhone(e.target.value))} />
          <input className="inp" aria-label={t("name")} placeholder={t("name")} value={newName} onChange={(e) => setNewName(e.target.value)} />
          <Button block disabled={!phoneOk(newPhone) || !newName.trim()} onClick={() => { setClient({ name: newName.trim(), phone: e164(newPhone) }); setStep("service"); }}>{t("next")}</Button>
        </>}

        {step === "service" && client && <>
          <h2 className="h2">{t("whatService", { name: client.name })}</h2>
          <div className="group">{(svc?.id === "keep" || svc?.ids) && (
            <button type="button" className="opt on" data-testid={svc.ids ? "sb-svc-rebook" : "sb-svc-keep"} onClick={() => setSvc(svc)}>
              <span className="bw-grow"><b>{svc.name}</b><span className="cap">{svc.minutes} min</span></span><b className="num">{formatCents(svc.cents)}</b></button>)}
            {services.map((s) => (
            <button key={s.id} type="button" className={`opt${svc?.id === s.id ? " on" : ""}`} data-testid="sb-svc" onClick={() => setSvc(s)}>
              <span className="bw-grow"><b>{s.name}</b><span className="cap">{s.minutes} min</span></span><b className="num">{formatCents(s.cents)}</b></button>))}
          </div>
          <Button variant="primary" block disabled={!svc} data-testid="sb-next" onClick={() => setStep("time")}>{t("next")}</Button>
        </>}

        {step === "time" && svc && <>
          <h2 className="h2">{t("when")}</h2>
          <div className="bw-days">{days.map((d) => {
            const dt = fromDayKey(d);
            return <button key={d} type="button" className={`bw-day${d === day ? " on" : ""}`} onClick={() => { setDay(d); setSlot(null); }}>
              <span className="cap">{dt.toLocaleDateString("en-US", { weekday: "short" })}</span><b>{dt.getDate()}</b></button>;
          })}</div>
          <div className="eyebrow">{t("freeTimes", { svc: `${svc.name} ${svc.minutes} min` })}</div>
          {slots === null ? <p className="cap" aria-busy="true">…</p> : slots.length === 0 ? <p className="cap">{t("noTimes")}</p> :
            <div className="bw-slots">{slots.map((m) => <button key={m} type="button" className={`bw-slot${slot === m ? " on" : ""}`} data-testid="sb-slot" onClick={() => setSlot(m)}>{fmtMin(m)}</button>)}</div>}
          <p className="cap">{t("freeNote")}</p>
          {msg && <p className="hint err" role="alert">{msg}</p>}
          <Button variant="primary" block disabled={slot === null} data-testid="sb-next" onClick={() => setStep("review")}>{t("next")}</Button>
        </>}

        {step === "review" && client && svc && slot !== null && <>
          <h2 className="h2">{t("check")}</h2>
          <div className="group">
            <div className="opt"><span className="cap bw-grow">{t("client")}</span><b>{client.name}</b></div>
            <div className="opt"><span className="cap bw-grow">{t("service")}</span><b>{svc.name} · {svc.minutes} min</b></div>
            <div className="opt"><span className="cap bw-grow">{t("whenL")}</span><b>{when(day, slot)}</b></div>
            <div className="opt"><span className="cap bw-grow">{t("withL")}</span><b>{t("you", { name: me.name })}</b></div>
            <div className="opt"><span className="cap bw-grow">{t("price")}</span><b className="num">{formatCents(svc.cents)}</b></div>
          </div>
          {msg && <p className="hint err" role="alert">{msg}</p>}
          {editId
            ? <Button variant="primary" block disabled={busy} data-testid="sb-save" onClick={() => void saveChange()}>{t("saveChange", { when: when(day, slot) })}</Button>
            : <Button variant="primary" block disabled={busy} data-testid="sb-book" onClick={() => void book()}>{t("bookBtn", { name: client.name.split(" ")[0], when: fmtMin(slot) })}</Button>}
        </>}

        {step === "done" && client && svc && slot !== null && <div className="bw-stack" data-testid="sb-done">
          <div className="bw-check">✓</div>
          <h2 className="h1 bw-center">{t("booked")}</h2>
          <p className="bw-center">{client.name} · {svc.name} · {when(day, slot)}</p>
          <p className="cap bw-center">{t("onCal")}</p>
          <Button variant="primary" block data-testid="sb-finish" onClick={finish}>{fromHome ? t("backHome") : t("backCal")}</Button>
        </div>}
      </div>
      <TechTabs me={me} />
    </div>
  );
}
