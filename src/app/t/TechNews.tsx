"use client";
// Tech phone news (Dec 14, Oliver): when the desk (or the booking page) adds, moves or cancels one of MY bookings,
// the phone says so right away: one ding + a toast "New booking: Mai · 2:45 PM" with Open → My schedule.
// Fed by the salon bell (useMyAppts → useLivePull), so it shows within ~1 s. What this phone already saw is kept per
// device (localStorage), so a reload never repeats old news; the first look on a phone tells nothing.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Toast } from "@/components/kit";
import { ding } from "@/lib/checkinAlerts";
import { dayKey } from "@/lib/booking/grid";
import { seenOf, techNews, type News, type Seen } from "@/lib/booking/techNews";
import { timeOf, useMyAppts } from "./data";
import type { TechMe } from "./tech";
import { ALERT_MS } from "@/lib/autoClose";
import { addBell } from "@/lib/bell";

const MINE = "nailpos.techMine";
/** This phone booked / changed / cancelled it itself: no news about it. */
export function markMine(id: string) {
  try { const s = new Set<string>(JSON.parse(sessionStorage.getItem(MINE) ?? "[]")); s.add(id); sessionStorage.setItem(MINE, JSON.stringify([...s])); } catch { /* private mode */ }
}
const mine = () => { try { return new Set<string>(JSON.parse(sessionStorage.getItem(MINE) ?? "[]")); } catch { return new Set<string>(); } };
const key = (me: TechMe) => `nailpos.techSeen.${me.salonId}.${me.id}`;
const readSeen = (me: TechMe): Seen | null => { try { const v = localStorage.getItem(key(me)); return v ? JSON.parse(v) : null; } catch { return null; } };

export default function TechNews({ me }: { me: TechMe }) {
  const t = useTranslations("tech");
  const router = useRouter();
  const list = useMyAppts(me, dayKey(new Date()), 14);
  const [news, setNews] = useState<News[]>([]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; if (!list.length) return; } // wait for the first pull
    const seen = readSeen(me);
    const fresh = techNews(seen, list, Date.now(), mine());
    try { localStorage.setItem(key(me), JSON.stringify({ ...(seen ?? {}), ...seenOf(list) })); } catch { /* full */ }
    if (!fresh.length) return;
    ding();
    try { navigator.vibrate?.(40); } catch { /* no buzz */ }
    setNews(fresh.sort((a, b) => a.appt.start.localeCompare(b.appt.start)));
    // Every one lands in the Bell right away (Dec 16, Oliver: "any notification should show in the bell").
    const now = new Date().toISOString();
    fresh.forEach((x) => addBell({ id: `booking:${x.kind}${x.appt.id}${x.appt.start}`, kind: "booking",
      title: t(x.kind === "new" ? "newsNew" : x.kind === "moved" ? "newsMoved" : "newsCancelled", { client: x.appt.client?.name || "—", time: timeOf(x.appt.start) }),
      href: "/t/schedule", at: now }));
  }, [list, me]); // eslint-disable-line react-hooks/exhaustive-deps
  // Closes by itself after 8 s (Dec 15, Oliver), slides down, and lands in the Bell; the booking is on My calendar anyway.
  const k = news[0] ? `${news[0].kind}${news[0].appt.id}${news[0].appt.start}` : null;
  if (!news.length || typeof document === "undefined") return null;
  const n = news[0]; // the soonest one first
  const time = timeOf(n.appt.start).replace(" ", "\u00a0");
  const client = n.appt.client?.name || "—";
  const msg = t(n.kind === "new" ? "newsNew" : n.kind === "moved" ? "newsMoved" : "newsCancelled", { client, time });
  return createPortal(
    <div className="tk-news" data-testid="tech-news" key={k ?? ""}>
      <Toast ms={ALERT_MS} action={{ label: t("newsOpen"), onClick: () => { setNews([]); router.push("/t/schedule"); } }}
        onDone={() => setNews([])}>
        {msg}{news.length > 1 ? ` · ${t("newsMore", { n: news.length - 1 })}` : ""}
      </Toast>
    </div>, document.body);
}
