"use client";
// Tech phone Activity tab (Dec 15, option C): my finishes, my clients checking in, bookings made for me, my tips.
import { useTranslations } from "next-intl";
import ActivityFeed from "@/components/ActivityFeed";
import { useFeed } from "@/lib/feed";
import { TechShell, useTechMe } from "../tech";

export default function TechActivity() {
  const t = useTranslations("feed");
  const { me, err } = useTechMe();
  const feed = useFeed(me?.salonId, true);
  return (
    <TechShell title={t("title")} me={me} err={err}>
      <div data-testid="activity-page">
        <ActivityFeed items={feed.items} readAt={feed.readAt} loaded={feed.loaded} tech onSeen={feed.markRead} />
      </div>
    </TechShell>
  );
}
