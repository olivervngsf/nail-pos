"use client";
// Activity list (Dec 15, option C): one shared piece for the desk page (/activity) and the tech phone tab (/t/activity).
// Filter chips · day groups · one ListRow per thing (StatusIcon + plain words + time) · tap opens it.
import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ListCard, ListRow, Empty, Skeleton } from "@/components/kit";
import StatusIcon from "@/components/StatusIcon";
import { formatCents } from "@/lib/money";
import { byDay, FILTERS, hrefOf, inFilter, isOpenNeed, toneOf, type FeedFilter, type FeedItem } from "@/lib/feed";

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });

export function useFeedWords(tech: boolean) {
  const t = useTranslations("feed");
  return (x: FeedItem): { title: string; sub: string } => {
    const who = x.client || t("walkIn");
    switch (x.type) {
      case "ready": return {
        title: x.byMe ? t("readyMine", { client: who }) : t("ready", { tech: x.by || t("aTech"), client: who }),
        sub: [x.number ? t("ticket", { n: x.number }) : "", x.cents ? formatCents(x.cents) : "", x.open ? t("toPay") : t("paidNow")].filter(Boolean).join(" · ") };
      case "checkin": return {
        title: x.mine || tech ? t("checkinMine", { client: who }) : t("checkin", { client: who, tech: x.tech || t("anyone") }),
        sub: [x.services, x.start ? t("booked", { time: time(x.start) }) : ""].filter(Boolean).join(" · ") };
      case "booking": return {
        title: t("booking", { client: who, when: x.start ? when(x.start) : "" }),
        sub: [!tech && x.tech ? t("with", { tech: x.tech }) : "", x.source === "web" || x.source === "google" ? t("online") : x.source === "staff" ? t("fromPhone") : t("fromDesk")].filter(Boolean).join(" · ") };
      case "cancel": return {
        title: t("cancel", { client: who, when: x.start ? when(x.start) : "" }),
        sub: !tech && x.tech ? t("with", { tech: x.tech }) : "" };
      case "paid": return {
        title: x.refunded ? t("refunded", { client: who }) : t("paid", { client: who, amt: formatCents(x.cents ?? 0) }),
        sub: [x.number ? t("ticket", { n: x.number }) : "", x.tip ? t(tech ? "myTip" : "tip", { amt: formatCents(x.tip) }) : ""].filter(Boolean).join(" · ") };
      case "system": return { title: x.title || t("system"), sub: x.body || "" };
    }
  };
}

export default function ActivityFeed({ items, readAt, loaded, tech, onSeen }: {
  items: FeedItem[]; readAt: string | null; loaded: boolean; tech: boolean; onSeen: () => void;
}) {
  const t = useTranslations("feed");
  const words = useFeedWords(tech);
  const [f, setF] = useState<FeedFilter>("all");
  // Opening the list = read (after a moment, so the new dots are seen first).
  const [seenAt] = useState(readAt);
  useEffect(() => { if (!loaded) return; const id = setTimeout(onSeen, 1500); return () => clearTimeout(id); }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => {
    const l = items.filter((x) => inFilter(x, f) && (tech ? x.group !== "system" : true));
    // Under "Needs me" the open ones come first.
    return f === "needs" ? [...l.filter(isOpenNeed), ...l.filter((x) => !isOpenNeed(x))] : l;
  }, [items, f, tech]);
  const groups = f === "needs" ? [{ day: "", items: shown }] : byDay(shown);
  const today = new Date(); const yest = new Date(Date.now() - 86_400_000);
  const k = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const dayLabel = (d: string) => d === k(today) ? t("today") : d === k(yest) ? t("yesterday")
    : new Date(`${d}T12:00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  const filters = FILTERS.filter((x) => !(tech && x === "system"));
  return (
    <div className="feed" data-testid="activity">
      <div className="feed-chips" role="group" aria-label={t("filter")}>
        {filters.map((x) => {
          const n = x === "needs" ? items.filter(isOpenNeed).length : 0;
          return <button key={x} type="button" className={`chip ${f === x ? "on" : ""}`} aria-pressed={f === x} onClick={() => setF(x)} data-testid={`feed-${x}`}>
            {t(`f_${x}`)}{n > 0 && <span className="feed-n">{n}</span>}</button>;
        })}
      </div>
      {!loaded ? <Skeleton lines={5} />
        : shown.length === 0 ? <Empty title={t("emptyTitle")} testId="feed-empty"
          action={<a className="btn sm" href={tech ? "/t/schedule" : "/calendar"}>{t("openCalendar")}</a>}>{t("empty")}</Empty>
        : groups.map((g) => (
          <ListCard key={g.day || "needs"} title={g.day ? dayLabel(g.day) : undefined}>
            {g.items.map((x) => {
              const w = words(x);
              const tone = toneOf(x);
              const fresh = !seenAt || x.at > seenAt;
              return <ListRow key={x.id} data-testid="feed-row" className={fresh ? "feed-new" : undefined} href={hrefOf(x, tech)}
                lead={tone === "info" ? <span className="feed-dot" aria-hidden /> : <StatusIcon tone={tone} />}
                title={w.title} meta={w.sub || undefined}
                trail={<span className="feed-time">{time(x.at)}{fresh && <span className="feed-unread" aria-label={t("new")} />}</span>} />;
            })}
          </ListCard>))}
    </div>
  );
}
