"use client";
// Desk Activity (Dec 15, Oliver picked C): every notice in one place, saved on the server per login.
import { useTranslations } from "next-intl";
import { LeftMenu, OfflineBanner, Page, SyncPill, TopBar } from "@/components/kit";
import ActivityFeed from "@/components/ActivityFeed";
import { useFeed } from "@/lib/feed";
import { useMe } from "@/lib/me";

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "NP";

export default function ActivityPage() {
  const t = useTranslations("feed");
  const who = useMe();
  const feed = useFeed(who.me?.salonId, false);
  const name = who.acting?.name ?? who.me?.name ?? "";
  return (
    <div className="app">
      <LeftMenu active="Activity" salonInitials={initials(who.me?.salonName ?? "")} me={name[0]} />
      <div className="col">
        <TopBar title={t("title")} fact={t("fact")}><SyncPill /></TopBar>
        <OfflineBanner />
        <Page width="contained" className="feed-page" data-testid="activity-page">
          <ActivityFeed items={feed.items} readAt={feed.readAt} loaded={feed.loaded} tech={false} onSeen={feed.markRead} />
        </Page>
      </div>
    </div>
  );
}
