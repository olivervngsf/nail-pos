"use client";
// Ready to pay (Dec 14, Oliver: "the tech clicked Finish and the front desk had no way to know").
// On every desk screen (mounted by the kit LeftMenu): a ticket a tech finished on their phone (tech_ready) pops up as
// "Kim finished · Trang Garcia · $85" with Charge $85 (straight to How to pay) and Got it. Rings once when it arrives.
// Live: ready_tickets(salon) every 15 s (desk roles; works on a QR salon device too, no person needed) and the finish is
// copied onto this device's ticket so the calendar, Today board and Checkout badge turn "Ready to pay" at once.
// Cancel asks (Dec 15, pick C): a tech's "Ask desk to cancel" (tech_cancel_ask) pops up in the same stack, red, with
// Open ticket (the desk decides there: Cancel ticket or Keep it open) and Got it. Live = cancel_asks(salon).
// Test copy: this device's tickets with readyAt (the sample slip page sets it). Got it = remembered on this device.
import { withFrom } from "@/lib/flowBack";
import { useLivePull } from "@/lib/live";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Button } from "@/components/kit";
import { SMS_ON, rpc } from "@/lib/auth";
import { ding } from "@/lib/checkinAlerts";
import { getTicket, patchLocal, useTickets } from "@/lib/checkout/store";
import { totals } from "@/lib/checkout/ticket";
import { formatCents } from "@/lib/money";
import { DEMO_DESK } from "@/lib/desk";
import { keyOf, unseenReady, type ReadyRow } from "@/lib/checkout/readyAlerts";
import { useAutoClose } from "@/lib/autoClose";
import { addBell } from "@/lib/bell";
import { useReasonWord } from "@/components/CancelParts";

type AskRow = { id: string; number: number; client_name: string; reason: string; note: string | null; asked_at: string; asked_by: string; appt_id: string | null };
type Ask = { id: string; number: number; client: string; reason: string; note: string; at: string; by: string };
const askKey = (a: Ask) => `ask:${a.id}@${a.at}`;

type Row = { id: string; number: number; client_name: string; cents: number; ready_at: string; ready_by: string; appt_id: string | null };

const SEEN = "nailpos.readySeen";
const seenList = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(SEEN) || "{}") as Record<string, string>; } catch { return {}; } };
function markSeenKeys(keys: string[]) {
  const s = seenList(); const now = new Date().toISOString();
  for (const k of keys) s[k] = now;
  try { localStorage.setItem(SEEN, JSON.stringify(s)); } catch { /* storage blocked */ }
}
function markSeen(rows: ReadyRow[]) {
  const s = seenList(); const now = new Date().toISOString(); const old = Date.now() - 2 * 86400_000;
  for (const k of Object.keys(s)) if (new Date(s[k]).getTime() < old) delete s[k];
  for (const r of rows) s[keyOf(r)] = now;
  try { localStorage.setItem(SEEN, JSON.stringify(s)); } catch { /* storage blocked */ }
}


export default function ReadyAlerts({ salonId }: { salonId: string | undefined }) {
  const t = useTranslations("ready");
  const path = usePathname() ?? "";
  const router = useRouter();
  const [rows, setRows] = useState<ReadyRow[]>([]);
  const [asks, setAsks] = useState<Ask[]>([]);
  const [tick, setTick] = useState(0);
  const local = useTickets(SMS_ON ? "__none" : DEMO_DESK.salonId);
  const rang = useRef<Set<string>>(new Set());

  // Test copy: this device's open tickets a tech finished.
  useEffect(() => {
    if (SMS_ON) return;
    setRows(local.filter((x) => x.status === "open" && x.readyAt).map((x) => ({ id: x.id, number: x.number ?? 0, client: x.client?.name ?? "",
      cents: totals(x).toPay, at: x.readyAt!, by: x.readyBy ?? "", apptId: null })));
    setAsks(local.filter((x) => x.status === "open" && x.cancelAsk).map((x) => ({ id: x.id, number: x.number ?? 0, client: x.client?.name ?? "",
      reason: x.cancelAsk!.reason, note: x.cancelAsk!.note, at: x.cancelAsk!.at, by: x.cancelAsk!.by })));
  }, [local]);

  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, [salonId]);
  useLivePull(salonId, SMS_ON && !!salonId, () => {
      if (!navigator.onLine || !salonId) return;
      void rpc<Row[]>("ready_tickets", { p_salon: salonId }).then((r) => {
        if (!alive.current) return;
        const list = (r ?? []).map((x): ReadyRow => ({ id: x.id, number: x.number, client: x.client_name, cents: Number(x.cents), at: x.ready_at, by: x.ready_by, apptId: x.appt_id }));
        // Copy the finish onto this device's ticket: calendar, Today board and the Checkout badge read it from there.
        for (const x of list) { const tk = getTicket(x.id); if (tk && tk.readyAt !== x.at) patchLocal(x.id, { readyAt: x.at, readyBy: x.by }); }
        setRows(list);
      }).catch(() => { /* offline or not a desk role: nothing to show */ });
      void rpc<AskRow[]>("cancel_asks", { p_salon: salonId }).then((r) => {
        if (!alive.current) return;
        const list = (r ?? []).map((x): Ask => ({ id: x.id, number: x.number, client: x.client_name, reason: x.reason, note: x.note ?? "", at: x.asked_at, by: x.asked_by }));
        // Copy the ask onto this device's ticket so its banner shows at once.
        for (const x of list) { const tk = getTicket(x.id); if (tk && tk.cancelAsk?.at !== x.at) patchLocal(x.id, { cancelAsk: { at: x.at, by: x.by, reason: x.reason, note: x.note } }); }
        setAsks(list);
      }).catch(() => { /* offline or not a desk role */ });
  }, ["tickets"]);

  const unseen = unseenReady(rows, typeof window === "undefined" ? {} : seenList())
    .filter((r) => !path.startsWith(`/checkout/${r.id}`)); // already on that ticket
  // Ring once per new finish (not on every poll, not again after a reload).
  useEffect(() => {
    const fresh = unseen.filter((r) => !rang.current.has(keyOf(r)));
    if (!fresh.length) return;
    fresh.forEach((r) => rang.current.add(keyOf(r)));
    if (fresh.some((r) => Date.now() - new Date(r.at).getTime() < 10 * 60_000)) ding();
  }, [unseen.map(keyOf).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const seen = typeof window === "undefined" ? {} : seenList();
  const askNew = asks.filter((a) => !seen[askKey(a)] && !path.startsWith(`/checkout/${a.id}`));
  useEffect(() => {
    const fresh = askNew.filter((a) => !rang.current.has(askKey(a)));
    if (!fresh.length) return;
    fresh.forEach((a) => rang.current.add(askKey(a)));
    if (fresh.some((a) => Date.now() - new Date(a.at).getTime() < 10 * 60_000)) ding();
  }, [askNew.map(askKey).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  if ((!unseen.length && !askNew.length) || typeof document === "undefined") return null;
  const shown = unseen.slice(0, 2);
  const gotIt = (list: ReadyRow[]) => { markSeen(list); setTick(tick + 1); };
  // Portal: the left menu folds away (Hide menu) and phones hide the bottom bar on ticket steps; the alert must not.
  return createPortal(
    <div className="rd-stack" data-testid="ready-alerts" aria-live="polite">
      {askNew.slice(0, 2).map((a) => <AskOne key={askKey(a)} a={a} onGot={() => { markSeenKeys([askKey(a)]); setTick(tick + 1); }}
        onOpen={() => { markSeenKeys([askKey(a)]); setTick(tick + 1); router.push(withFrom(`/checkout/${a.id}`)); }} />)}
      {shown.map((r) => <One key={keyOf(r)} r={r} onGot={() => gotIt([r])}
        onCharge={() => { gotIt([r]); router.push(withFrom(`/checkout/${r.id}?pay=1`)); }} />)}
      {unseen.length > 2 && <button type="button" className="btn sm rd-more" onClick={() => gotIt(unseen)}>{t("more", { n: unseen.length - 2 })}</button>}
    </div>, document.body);
}

// One alert. Closes by itself after 8 s (slides out right; paused while hovered, touched or focused). Closing by
// itself = seen on this device, like Got it; it is in the Bell (top bar) from the start, so it isn't lost; the ticket still says
// "Ready to pay" on the calendar, Today board + Checkout.
function One({ r, onGot, onCharge }: { r: ReadyRow; onGot: () => void; onCharge: () => void }) {
  const t = useTranslations("ready");
  const amt = formatCents(r.cents);
  const time = new Date(r.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const title = t("title", { name: r.by || t("theTech"), client: r.client || t("walkIn") });
  // Every finish lands in the Bell the moment it shows (Dec 16, Oliver: "any notification should show in the bell").
  useEffect(() => {
    addBell({ id: `ready:${keyOf(r)}`, kind: "ready", title, sub: [r.number ? t("ticket", { n: r.number }) : "", t("charge", { amt })].filter(Boolean).join(" · "),
      href: withFrom(`/checkout/${r.id}?pay=1`), at: r.at });
  }, [keyOf(r)]); // eslint-disable-line react-hooks/exhaustive-deps
  const hold = useAutoClose(keyOf(r), onGot);
  return (
    <div className="rd-one" role="status" data-testid="ready-alert" {...hold}>
      <span className="rd-ic" aria-hidden><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg></span>
      <span className="rd-txt">
        <b>{title}</b>
        <span className="cap">{[r.number ? t("ticket", { n: r.number }) : "", time].filter(Boolean).join(" · ")}</span>
      </span>
      <span className="rd-acts">
        <Button size="sm" onClick={onGot} data-testid="ready-got">{t("gotIt")}</Button>
        <Button size="sm" variant="primary" onClick={onCharge} data-testid="ready-charge">
          <span className="num">{t("charge", { amt })}</span></Button>
      </span>
    </div>
  );
}

// A tech asks the desk to cancel: red mark, who + ticket + reason, Open ticket (the desk decides there) + Got it.
// Closes by itself after 8 s like the others; it stays in the Bell and as a banner on the ticket until the desk answers.
function AskOne({ a, onGot, onOpen }: { a: Ask; onGot: () => void; onOpen: () => void }) {
  const t = useTranslations("cancel");
  const word = useReasonWord();
  const title = t("popTitle", { name: a.by || t("theTech"), n: a.number || "—" });
  const sub = [a.client, word(a.reason), a.note ? `“${a.note}”` : ""].filter(Boolean).join(" · ");
  useEffect(() => {
    addBell({ id: askKey(a), kind: "cancel", title, sub, href: withFrom(`/checkout/${a.id}`), at: a.at });
  }, [askKey(a)]); // eslint-disable-line react-hooks/exhaustive-deps
  const hold = useAutoClose(askKey(a), onGot);
  return (
    <div className="rd-one rd-ask" role="status" data-testid="ask-alert" {...hold}>
      <span className="rd-ic rd-ic-bad" aria-hidden>✕</span>
      <span className="rd-txt"><b>{title}</b><span className="cap">{sub}</span></span>
      <span className="rd-acts">
        <Button size="sm" onClick={onGot} data-testid="ask-got">{t("popGot")}</Button>
        <Button size="sm" variant="primary" onClick={onOpen} data-testid="ask-open">{t("popOpen")}</Button>
      </span>
    </div>
  );
}
