"use client";
// Tech scans the ticket slip QR → this page on their phone: tap the services they did; they go on the ticket
// under their name. Front desk sees them appear and charges. (Ticket slip flow.)
// Ready for bill (Dec 13, Oliver + Elang): while the client is in the chair the tech adds upsells freely; "Finish
// desk" then locks the ticket for techs (database: tech_ready / _tech_ticket_open). Only the desk can reopen it.
import { useCallback, useEffect, useRef, useState } from "react";
import { useLivePull } from "@/lib/live";
import { useRouter, useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Avatar, Button, Dialog, PhoneBar, Toast } from "@/components/kit";
import { getSupabase } from "@/lib/supabase/client";
import { SMS_ON, isSignedIn, rpc } from "@/lib/auth";
import { formatCents as $, parseDollars } from "@/lib/money";
import { DEMO_DESK } from "@/lib/desk";
import { patchLocal } from "@/lib/checkout/store";
import { readTop, saveUse, topIds, type TopCounts } from "@/lib/techTop";

type Line = { id: string; name: string; cents: number; staff_id: string | null; staff: string | null };
type Tip = { cash_cents: number; card_cents: number; fee_cents: number };
type T = { id: string; number: number; status: string; paid_at: string | null; ready_at?: string | null; ready_by?: string | null; salon_id: string; me: string | null; client: string | null; salon: string; my_tip: Tip | null; lines: Line[] };
type Svc = { id: string; category: string; name: string; minutes: number; price_cents: number; price_from: boolean };

export default function TechTicket({ id }: { id: string }) {
  const t = useTranslations("slip");
  const f = useFormatter();
  const router = useRouter();
  const params = useSearchParams();
  const [tk, setTk] = useState<T | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [svc, setSvc] = useState<Svc[]>([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [cName, setCName] = useState("");
  const [cPrice, setCPrice] = useState("");
  const [asking, setAsking] = useState(false);
  const [top, setTop] = useState<TopCounts>({});
  // Test copy: a sample ticket on this device (Kim + Rosa), so the flow can be tried without the live site.
  const demo = !SMS_ON;

  // Techs can't read tickets in general; tech_ticket shows just this one (no client phone).
  const load = useCallback(async () => {
    if (!SMS_ON) return undefined;
    try {
      const data = await rpc<T>("tech_ticket", { p_ticket: id });
      setTk(data);
      return data;
    } catch { setErr(t("notFound")); return undefined; }
  }, [id, t]);

  useEffect(() => {
    if (demo) {
      const kim = DEMO_DESK.staff[0];
      setMe(kim.id);
      // Started from a booking on this device (Start on Home / My schedule): its client + booked services.
      let started: { client: string; services: { name: string; cents: number }[] } | null = null;
      try { started = JSON.parse(sessionStorage.getItem(`nailpos.demoStart.${id}`) ?? "null"); } catch { /* none */ }
      setTk({ id, number: 1284, status: "open", paid_at: null, ready_at: null, ready_by: null, salon_id: DEMO_DESK.salonId, me: kim.id, client: started?.client || "Rosa", salon: DEMO_DESK.salonName, my_tip: null,
        lines: started ? started.services.map((x, i) => ({ id: `demo-s${i}`, name: x.name, cents: x.cents, staff_id: kim.id, staff: kim.name }))
          : [{ id: "demo-l1", name: "Fill", cents: 4000, staff_id: kim.id, staff: kim.name }] });
      setSvc(DEMO_DESK.services.map((s) => ({ id: s.id, category: s.cat, name: s.name, minutes: s.minutes, price_cents: s.cents, price_from: s.priceFrom })));
      return;
    }
    void (async () => {
      if (!(await isSignedIn())) return router.replace(`/login?next=${encodeURIComponent(`/t/ticket/${id}`)}`);
      const x = await load();
      if (!x) return;
      if (!x.me) { setErr(t("notFound")); return; }
      setMe(x.me);
      const { data } = await getSupabase()!.from("services").select("id,category,name,minutes,price_cents,price_from").eq("salon_id", x.salon_id).is("archived_at", null).order("sort");
      setSvc((data ?? []) as Svc[]);
    })();
  }, [id, load, router, t, demo]);
  // Live: the desk adding, removing or charging this ticket shows on the phone within a second (5 s timer if the bell is down).
  useLivePull(tk?.salon_id, !demo && !!me && tk?.status === "open", () => void load(), ["tickets", "ticket_lines", "payments"]);

  useEffect(() => { if (tk?.salon_id && me) setTop(readTop(tk.salon_id, me)); }, [tk?.salon_id, me]);
  // Home "Finish · $X" opens the ticket straight on the finish question (only while it can still be finished).
  const askedOnce = useRef(false);
  useEffect(() => {
    if (askedOnce.current || !tk || !me || params.get("finish") !== "1") return;
    askedOnce.current = true;
    if (tk.status === "open" && !tk.ready_at && tk.lines.some((l) => l.staff_id === me)) setAsking(true);
  }, [tk, me, params]);

  const say = (s: string) => { setToast(s); setTimeout(() => setToast(""), 2500); };
  /** Plain words for a refused change (paid, or already sent to the front desk). */
  const why = (e: unknown) => { const m = (e as Error).message; return m.includes("front desk") ? t("readyLocked") : m.includes("paid") ? t("paid") : m; };
  const demoLine = (name: string, cents: number) => setTk((x) => x && ({ ...x, lines: [...x.lines, { id: crypto.randomUUID(), name, cents, staff_id: me, staff: DEMO_DESK.staff[0].name }] }));
  const add = async (s: Svc) => {
    setBusy(true);
    try {
      if (demo) demoLine(s.name, s.price_cents);
      else { await rpc("tech_add_service", { p_ticket: id, p_line: crypto.randomUUID(), p_service: s.id }); await load(); }
      if (tk && me) setTop(saveUse(tk.salon_id, me, s.id));
      say(t("added", { name: s.name }));
    } catch (e) { say(why(e)); void load(); }
    setBusy(false);
  };
  // Not on the menu: the tech types a name + price (logged with their name, desk can still change the price).
  const addCustom = async () => {
    const cents = parseDollars(cPrice);
    const name = cName.trim();
    if (!name || name.length > 60 || cents === null || cents > 100000) { say(t("customBad")); return; }
    setBusy(true);
    try {
      if (demo) demoLine(name, cents);
      else { await rpc("tech_add_custom", { p_ticket: id, p_line: crypto.randomUUID(), p_name: name, p_cents: cents, p_minutes: 15 }); await load(); }
      setCName(""); setCPrice(""); say(t("added", { name }));
    } catch (e) { say(why(e)); void load(); }
    setBusy(false);
  };
  const remove = async (l: Line) => {
    setBusy(true);
    try {
      if (demo) setTk((x) => x && ({ ...x, lines: x.lines.filter((y) => y.id !== l.id) }));
      else { await rpc("tech_remove_line", { p_ticket: id, p_line: l.id }); await load(); }
    } catch (e) { say(why(e)); void load(); }
    setBusy(false);
  };
  // Done with the client: send to the front desk. After this the tech can't add or remove (the desk can reopen).
  const send = async () => {
    setBusy(true);
    try {
      if (demo) { const at = new Date().toISOString(); setTk((x) => x && ({ ...x, ready_at: at, ready_by: DEMO_DESK.staff[0].name })); patchLocal(id, { readyAt: at, readyBy: DEMO_DESK.staff[0].name }); }
      else { await rpc("tech_ready", { p_ticket: id }); await load(); }
      setAsking(false); say(t("sentToDesk"));
    } catch (e) { say(why(e)); }
    setBusy(false);
  };

  if (err) return <main className="phone tk-phone"><div className="pbody" style={{ paddingTop: 32 }}><div className="card pad"><b>{err}</b></div></div></main>;
  if (!tk) return <main className="phone tk-phone" aria-busy="true" />;

  const lines = tk.lines;
  const mine = lines.filter((l) => l.staff_id === me), others = lines.filter((l) => l.staff_id !== me);
  const open = tk.status === "open";
  const ready = open && !!tk.ready_at;
  const canEdit = open && !ready;
  const total = lines.reduce((x, l) => x + Number(l.cents), 0);
  const hhmm = (iso: string) => f.dateTime(new Date(iso), { hour: "numeric", minute: "2-digit" });
  const list = svc.filter((s) => (s.name + " " + s.category).toLowerCase().includes(q.trim().toLowerCase()));
  const usual = topIds(top, svc.map((s) => s.id)).map((sid) => svc.find((s) => s.id === sid)!);
  // One list: the tech's usual first (tagged), then the rest of the menu. Minutes + price lined up on the right.
  const usualIds = new Set(usual.map((u) => u.id));
  const optRow = (s: Svc, test: string, isUsual = false) => (
    <button key={s.id} type="button" className="opt tk-opt" disabled={busy} data-testid={test} onClick={() => void add(s)}>
      <span className="g"><b style={{ fontWeight: 500 }}>{s.name}</b>{isUsual && <span className="tk-usual">{t("usualTag")}</span>}</span>
      {s.minutes > 0 && <span className="tk-min">{t("plusMin", { n: s.minutes })}</span>}
      <span className="num">{$(Number(s.price_cents))}{s.price_from ? "+" : ""}</span>
    </button>
  );

  return (
    <main className="phone tk-phone">
      {/* Always a way back to the tech's Home (Oliver, Dec 14: after Start → Finish the tech was stuck here). */}
      <PhoneBar title={t("ticket", { n: tk.number })} left={<button type="button" className="btn ghost" data-testid="tk-back" onClick={() => router.push("/t")}>{t("backHome")}</button>} />
      <div className={`pbody${canEdit && mine.length > 0 ? " tk-has-bar" : ""}`}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Avatar name={tk.client || "?"} />
          <div style={{ flex: 1 }}><div className="h2">{tk.client || t("walkIn")}</div><div className="cap">{tk.salon}</div></div>
        </div>
        {!open && <div className="note" data-testid="slip-closed">
          <b>{tk.status === "paid" ? t("paidAt", { time: tk.paid_at ? f.dateTime(new Date(tk.paid_at), { hour: "numeric", minute: "2-digit" }) : "" }) : tk.status === "refunded" ? t("refunded") : t("voided")}</b>
          <div className="cap">{t("locked")}</div>
        </div>}
        {ready && <div className="note" data-testid="slip-ready">
          <b>{t("readyAt", { time: hhmm(tk.ready_at!), name: tk.ready_by ?? "" })}</b>
          <div className="cap">{t("readyLocked")}</div>
          <Button style={{ marginTop: 10 }} onClick={() => router.push("/t")} data-testid="ready-home">{t("doneHome")}</Button>
        </div>}

        <h3 className="tk-h">{t("yours")}</h3>
        <div className="group" data-testid="my-lines">
          {mine.length ? mine.map((l) => (
            <div className="row" key={l.id}>
              <span className="g"><b style={{ fontWeight: 600 }}>{l.name}</b></span>
              <span className="num">{$(Number(l.cents))}</span>
              {canEdit && <Button size="sm" variant="ghost" aria-label={t("remove", { name: l.name })} disabled={busy} onClick={() => void remove(l)}>✕</Button>}
            </div>
          )) : <div className="row"><span className="cap">{t("noneYet")}</span></div>}
        </div>

        {others.length > 0 && <>
          <h3 className="tk-h">{t("others")}</h3>
          <div className="group">{others.map((l) => <div className="row s" key={l.id}><span className="g">{l.name}<span className="cap">{l.staff ?? t("noTech")}</span></span><span className="num">{$(Number(l.cents))}</span></div>)}</div>
        </>}

        {!open && tk.my_tip && <>
          <h3 className="tk-h">{t("yourTip")}</h3>
          <div className="group" data-testid="my-tip"><div className="row">
            {tk.my_tip.cash_cents + tk.my_tip.card_cents > 0 ? <>
              <span className="g"><b style={{ fontWeight: 600 }} className="num">{$(Number(tk.my_tip.cash_cents) + Number(tk.my_tip.card_cents))}</b>
                <span className="cap" style={{ display: "block" }}>{[
                  Number(tk.my_tip.cash_cents) > 0 && t("tipCash", { amount: $(Number(tk.my_tip.cash_cents)) }),
                  Number(tk.my_tip.card_cents) > 0 && t("tipCard", { amount: $(Number(tk.my_tip.card_cents)) }),
                  Number(tk.my_tip.fee_cents) > 0 && t("tipFee", { amount: $(Number(tk.my_tip.fee_cents)) }),
                ].filter(Boolean).join(" · ")}</span></span>
            </> : <span className="cap">{t("noTip")}</span>}
          </div></div>
        </>}

        {canEdit && <>
          <h3 className="tk-h">{t("addH")}</h3>
          <input className="inp" placeholder={t("search")} aria-label={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
          {!q.trim() && usual.length > 0 && <div className="group" data-testid="usual">{usual.map((s) => optRow(s, `usual-${s.name}`, true))}</div>}
          <div className="group">{list.filter((s) => q.trim() || !usualIds.has(s.id)).map((s) => optRow(s, `add-${s.name}`, usualIds.has(s.id)))}</div>
          <h3 className="tk-h">{t("customTitle")}</h3>
          <div className="group" style={{ padding: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input className="inp" style={{ flex: "2 1 160px" }} placeholder={t("customName")} aria-label={t("customName")} maxLength={60} value={cName} onChange={(e) => setCName(e.target.value)} data-testid="custom-name" />
            <input className="inp num" style={{ flex: "1 1 90px" }} inputMode="decimal" placeholder="$0.00" aria-label={t("customPrice")} value={cPrice} onChange={(e) => setCPrice(e.target.value)} data-testid="custom-price" />
            <Button disabled={busy || !cName.trim() || !cPrice.trim()} onClick={() => void addCustom()} data-testid="custom-add">{t("customAdd")}</Button>
          </div>
        </>}
      </div>
      {/* Finish sits at the bottom with the running total: the one dark button on this page. */}
      {canEdit && mine.length > 0 && <div className="tk-bar" data-testid="tk-bar"><div className="tk-bar-in">
        <span className="g"><span className="cap">{t("nServices", { n: mine.length })}</span><b>{$(total)}</b></span>
        <Button variant="primary" disabled={busy} onClick={() => setAsking(true)} data-testid="send-desk">{t("sendDesk")}</Button>
      </div></div>}
      {asking && <Dialog title={t("sendAsk", { amount: $(total) })} onClose={() => setAsking(false)} testId="send-ask"
        footer={<><Button disabled={busy} onClick={() => setAsking(false)} data-testid="send-no">{t("sendNo")}</Button><Button variant="primary" disabled={busy} onClick={() => void send()} data-testid="send-yes">{t("sendYes")}</Button></>}>
        <p className="cap" style={{ margin: 0 }}>{t("sendAskSub")}</p>
      </Dialog>}
      {toast && <Toast>{toast}</Toast>}
    </main>
  );
}
