"use client";
// Activity list (Dec 15, option C): one shared piece for the desk page (/activity) and the tech phone tab (/t/activity).
// Filter chips · day groups · one ListRow per thing (StatusIcon + plain words + time) · tap opens it.
import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { ListCard, ListRow, Empty, Skeleton, EventIcon } from "@/components/kit";
import { formatCents } from "@/lib/money";
import { actionOf, byDay, FILTERS, foldFeed, hrefOf, iconOf, inFilter, isOpenCheckin, isOpenNeed, type FeedFilter, type FeedIcon, type FeedItem } from "@/lib/feed";

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });


/** The shared kit EventIcon: person = checked in, ticket = finished, $ = paid, calendar + = booked, ✕ = cancelled, ! = owner alert. */
export function FeedMark({ icon }: { icon: FeedIcon }) {
  return <EventIcon kind={icon} />;
}

export function useFeedWords(tech: boolean) {
  const t = useTranslations("feed");
  /** Clearer rows (Oliver, Dec 15): WHO first · one coloured WORD for what happened · MONEY on the right · one grey line of details. */
  return (x: FeedItem): { who: string; word: string; sub: string; cents?: number } => {
    const who = x.client || t("walkIn");
    // One visit = one row: "Booked Mon 2:00 PM → Here 11:11 AM → Paid 11:26 AM" (same day = time only).
    const steps = (v: FeedItem) => (v.steps ?? []).map((s) =>
      `${t(`s_${s.k}`)} ${new Date(s.at).toDateString() === new Date(v.at).toDateString() ? time(s.at) : when(s.at)}`).join(" → ");
    const tk = x.number ? t("ticket", { n: x.number }) : "";
    switch (x.type) {
      case "ready": return { who, word: x.open ? t("toPay") : t("paidNow"), cents: x.cents,
        sub: [tk, steps(x), x.steps ? "" : x.byMe ? t("youFinished") : t("techFinished", { tech: x.by || t("aTech") })].filter(Boolean).join(" · ") };
      case "checkin": return { who, word: t("w_here"),
        sub: [steps(x) || (isOpenCheckin(x) ? "" : x.handled ? t("started") : t("notStarted")), x.services, x.start ? t("booked", { time: time(x.start) }) : "", !tech && !x.mine ? t("for", { tech: x.tech || t("anyone") }) : ""].filter(Boolean).join(" · ") };
      case "booking": return { who, word: t("w_book"),
        sub: [x.start ? when(x.start) : "", !tech && x.tech ? t("with", { tech: x.tech }) : "", x.source === "web" || x.source === "google" ? t("online") : x.source === "staff" ? t("fromPhone") : t("fromDesk")].filter(Boolean).join(" · ") };
      case "moved": return { who, word: t("w_moved"),
        sub: [x.from && x.start ? t("fromTo", { from: when(x.from), to: when(x.start) }) : x.start ? when(x.start) : "",
          x.fromTech && x.tech && x.fromTech !== x.tech ? t("techTo", { from: x.fromTech, to: x.tech }) : !tech && x.tech ? t("with", { tech: x.tech }) : "",
          x.by === "client" ? t("byClient") : ""].filter(Boolean).join(" · ") };
      case "cancel": return { who, word: t("w_cxl"),
        sub: [x.start ? when(x.start) : "", !tech && x.tech ? t("with", { tech: x.tech }) : ""].filter(Boolean).join(" · ") };
      case "paid": return { who, word: x.refunded ? t("w_refund") : t("paidNow"), cents: x.refunded ? undefined : x.cents,
        sub: [tk, x.tip ? t(tech ? "myTip" : "tip", { amt: formatCents(x.tip) }) : "", steps(x),
          !x.steps && x.finishedAt && !x.refunded ? t("afterFinish", { n: Math.max(0, Math.round((new Date(x.at).getTime() - new Date(x.finishedAt).getTime()) / 60000)) }) : ""].filter(Boolean).join(" · ") };
      case "system": return { who: x.title || t("system"), word: t("w_alert"), sub: x.body || "" };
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
  // What was already seen when the list opened (the dots stay for this visit; the count clears at once).
  const [seenAt, setSeenAt] = useState<string | null | undefined>(undefined);
  useEffect(() => { if (loaded && seenAt === undefined) setSeenAt(readAt); }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!loaded) return; const id = setTimeout(onSeen, 0); return () => clearTimeout(id); }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => {
    const l = foldFeed(items).filter((x) => inFilter(x, f) && (tech ? x.group !== "system" : true));
    // Under "Needs me" the open ones come first.
    return f === "needs" ? [...l.filter((x) => isOpenNeed(x)), ...l.filter((x) => !isOpenNeed(x))] : l;
  }, [items, f, tech]);
  // "Needs you" sits on top in its own box (finished not paid, here not seated); it leaves once it's done.
  const needs = shown.filter((x) => isOpenNeed(x));
  const groups = byDay(shown.filter((x) => !isOpenNeed(x)));
  const row = (x: FeedItem) => {
    const w = words(x);
    const fresh = seenAt !== undefined && (!seenAt || x.at > seenAt);
    const act = actionOf(x, tech);
    const icon = iconOf(x);
    const mark = <span className="feed-lead"><FeedMark icon={icon} />{fresh && <span className="feed-unread" aria-label={t("new")} />}</span>;
    const title = <span className="feed-t"><span className="feed-who">{w.who}</span><span className={`feed-w ev-${icon}`}>{w.word}</span></span>;
    const money = w.cents ? formatCents(w.cents) : undefined;
    // Money on the right when there is some; else the time sits there. Details = one grey line, never wraps.
    const meta = [w.sub, money ? time(x.at) : ""].filter(Boolean).join(" · ");
    const value = money ?? <span className="feed-time">{time(x.at)}</span>;
    const common = { "data-testid": "feed-row", "data-kind": icon, className: [fresh ? "feed-new" : "", x.steps ? "feed-visit" : ""].filter(Boolean).join(" ") || undefined, lead: mark, title, meta, value } as const;
    // A row with a shortcut: the button is the tap (no link inside a link); without one, the whole row opens it.
    return act
      ? <ListRow key={x.id} {...common} className={[common.className, "lr-stack"].filter(Boolean).join(" ")} trail={<Link href={act.href} className={`btn sm${act.main ? " primary" : ""}`} data-testid={`feed-act-${act.key}`}>{t(`act_${act.key}`)}</Link>} />
      : <ListRow key={x.id} {...common} href={hrefOf(x, tech)} />;
  };
  const today = new Date(); const yest = new Date(Date.now() - 86_400_000);
  const k = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const dayLabel = (d: string) => d === k(today) ? t("today") : d === k(yest) ? t("yesterday")
    : new Date(`${d}T12:00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  const filters = FILTERS.filter((x) => !(tech && x === "system"));
  return (
    <div className="feed" data-testid="activity">
      <div className="feed-chips" role="group" aria-label={t("filter")}>
        {filters.map((x) => {
          const n = x === "needs" ? foldFeed(items).filter((x) => isOpenNeed(x)).length : 0;
          return <button key={x} type="button" className={`chip ${f === x ? "on" : ""}`} aria-pressed={f === x} onClick={() => setF(x)} data-testid={`feed-${x}`}>
            {t(`f_${x}`)}{n > 0 && <span className="feed-n">{n}</span>}</button>;
        })}
      </div>
      {!loaded ? <Skeleton lines={5} />
        : shown.length === 0 ? <Empty title={t("emptyTitle")} testId="feed-empty"
          action={<a className="btn sm" href={tech ? "/t/schedule" : "/calendar"}>{t("openCalendar")}</a>}>{t("empty")}</Empty>
        : <>
          {needs.length > 0 && <ListCard className="feed-needs" title={<>{t("needsYou")} <span className="cap">{needs.length}</span></>} data-testid="feed-needbox">
            {needs.map(row)}</ListCard>}
          {groups.map((g) => {
            const paid = g.items.reduce((n, x) => n + (x.type === "paid" && !x.refunded ? x.cents ?? 0 : 0), 0);
            return <ListCard key={g.day || "all"} title={g.day ? <>{dayLabel(g.day)}{paid > 0 && !tech && <span className="cap feed-sum">{t("dayPaid", { amt: formatCents(paid) })}</span>}</> : undefined}>
              {g.items.map(row)}</ListCard>;
          })}
        </>}
    </div>
  );
}
