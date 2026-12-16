"use client";
// Checkout home: open tickets (this desk + others), paid today, New ticket. Two layouts (List / Cards, HomeViews.tsx);
// the owner picks one for the salon in Settings → Payments.
import { keepFrom } from "@/lib/flowBack";
import { useLivePull } from "@/lib/live";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, LeftMenu, OfflineBanner, SyncPill, TopBar, Page } from "@/components/kit";
import { getActing, useDesk } from "@/lib/desk";
import { NEW_FOR } from "@/lib/clients";
import { dropPractice, pullTickets, putTicket, startPractice, useTickets } from "@/lib/checkout/store";
import { type Ticket } from "@/lib/checkout/ticket";
import { shareGo } from "@/lib/sharedNav";
import { useHomeLayout } from "@/lib/checkout/homeLayout";
import HomeView, { ScanBox } from "./HomeViews";
import { formatCents } from "@/lib/money";
import { homeFacts } from "@/lib/checkout/home";
import { getTicket } from "@/lib/checkout/store";
import { parseTicketScan } from "@/lib/print/print";
import { keepTapWarm } from "@/lib/app/reader";
import TapIntro from "@/components/TapIntro";

/** Computer / iPad (600px+): scan box + New ticket sit in the top bar. Phones keep them on the page. */
function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 600px)");
    const on = () => setWide(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

/** Top bar too tight for the long scan words (iPhone Duo open, iPad upright): 600–899px. */
function useSnug() {
  const [snug, setSnug] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 600px) and (max-width: 899px)");
    const on = () => setSnug(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return snug;
}

const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };

export default function CheckoutHome() {
  const t = useTranslations("checkout");
  const router = useRouter();
  const { desk, err } = useDesk();
  const all = useTickets(desk?.salonId ?? "");
  const { layout } = useHomeLayout(desk?.salonId, desk?.mode === "demo");
  const wide = useWide();
  const snug = useSnug();

  useEffect(() => { if (desk?.mode === "live") keepTapWarm(desk.salonId); }, [desk]); // iPhone app: Tap to Pay ready before the first tap
  useLivePull(desk?.salonId, desk?.mode === "live", () => {
    if (!desk) return;
    const name = (id: string) => desk.staff.find((s) => s.id === id)?.name ?? "";
    void pullTickets(desk.salonId, name, startOfDay()).catch(() => { /* offline: device copy */ });
  }, ["tickets", "ticket_lines", "payments"]);

  // "New ticket" from a client's profile: /checkout?new=1 with the client waiting in this tab.
  useEffect(() => {
    const qs = new URLSearchParams(location.search);
    if (!desk || !qs.has("new")) return;
    let client: Ticket["client"];
    try { client = JSON.parse(sessionStorage.getItem(NEW_FOR) ?? "null") ?? undefined; sessionStorage.removeItem(NEW_FOR); } catch { /* none */ }
    const acting = getActing();
    const id = crypto.randomUUID();
    putTicket({ id, salonId: desk.salonId, status: "open", createdAt: new Date().toISOString(), lines: [], tips: {}, note: "", client,
      openedBy: acting?.membership_id ?? desk.me.membership_id, deviceId: desk.device?.id });
    router.replace(keepFrom(`/checkout/${id}`, qs)); // back to the client's page after paying (F3)
  }, [desk, router]);

  // Practice $1 ticket from the Today checklist (onboarding part 5): device only, straight to How to pay.
  useEffect(() => {
    const qs = new URLSearchParams(location.search);
    if (!desk) return;
    if (!qs.has("practice")) { dropPractice(); return; } // back on the list = practice is over, nothing left behind
    const acting = getActing();
    const me = acting?.membership_id ?? desk.me.membership_id;
    const staff = desk.staff.find((s) => s.id === me) ?? desk.staff.find((s) => s.role === "tech") ?? desk.staff[0];
    const id = startPractice(desk.salonId, staff && { id: staff.id, name: staff.name }, t("practiceLine"), me, desk.device?.id);
    qs.delete("practice"); qs.set("pay", "1");
    router.replace(`/checkout/${id}?${qs.toString()}`);
  }, [desk, router, t]);

  // Scan a ticket slip (NetumScan types the QR link + Enter), or type a ticket number.
  const [scan, setScan] = useState("");
  const [scanMsg, setScanMsg] = useState("");
  const allRef = useRef(all); allRef.current = all;
  const openScanned = async (text: string) => {
    const q = parseTicketScan(text);
    if (!q || !desk) return setScanMsg(t("scanNone"));
    const find = () => q.id ? getTicket(q.id) : allRef.current.find((x) => x.number === q.number);
    let hit = find();
    if (!hit && desk.mode === "live") {
      const name = (id: string) => desk.staff.find((s) => s.id === id)?.name ?? "";
      await pullTickets(desk.salonId, name, q.id ? "" : startOfDay(), q.id).catch(() => null);
      hit = q.id ? getTicket(q.id) : undefined;
    }
    if (hit && hit.salonId === desk.salonId) { setScan(""); setScanMsg(""); router.push(`/checkout/${hit.id}`); }
    else setScanMsg(t("scanNone"));
  };
  // A scanner types fast and ends with Enter: catch it even when the box isn't focused.
  useEffect(() => {
    let buf = "", last = 0;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      const now = Date.now();
      if (now - last > 80) buf = "";
      last = now;
      if (e.key === "Enter") { if (buf.length >= 4) void openScanned(buf); buf = ""; return; }
      if (e.key.length === 1) buf += e.key;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (err) return <Page width="contained" style={{ padding: 24 }}><p className="hint err">{err}</p></Page>;
  if (!desk) return <div className="app" aria-busy="true" />;

  const today = startOfDay();
  const open = all.filter((x) => x.status === "open" && (x.lines.length || x.client?.name || x.number));
  const paid = all.filter((x) => x.status === "paid" && (x.payment?.at ?? x.createdAt) >= today);
  const acting = getActing();
  const cards = layout === "cards";

  const newTicket = () => {
    const id = crypto.randomUUID();
    putTicket({ id, salonId: desk.salonId, status: "open", createdAt: new Date().toISOString(), lines: [], tips: {}, note: "", openedBy: acting?.membership_id ?? desk.me.membership_id, deviceId: desk.device?.id });
    router.push(`/checkout/${id}`);
  };
  return (
    <div className="app">
      <LeftMenu active="Checkout" salonInitials={desk.salonName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()} />
      <div className="col">
        <TopBar title={t("title")}
          fact={cards ? `${t("openCount", { n: open.length })} · ${formatCents(homeFacts(open, paid).toCollect)}` : t("openCount", { n: open.length })}
          find={wide ? <ScanBox short={snug} scan={scan} setScan={setScan} onScan={() => void openScanned(scan)} /> : undefined}
          action={wide && !cards ? <Button variant="primary" className="ck-new" data-testid="new-ticket" onClick={newTicket}>{t("newTicket")}</Button> : undefined}>
          <SyncPill />
        </TopBar>
        <OfflineBanner />
        <Page width="contained" className="co-home ck-home" data-layout={layout}>
          <HomeView inBar={wide} layout={layout} open={open} paid={paid} scan={scan} setScan={setScan} onScan={() => void openScanned(scan)} scanMsg={scanMsg} demo={desk.mode === "demo"}
            onNew={newTicket} go={(x, pay) => shareGo(document.querySelector<HTMLElement>(`[data-share="ticket-${x.id}"]`), () => router.push(`/checkout/${x.id}${pay ? "?pay=1" : ""}`))} />
        </Page>
      </div>
      <TapIntro desk={desk} />
    </div>
  );
}
