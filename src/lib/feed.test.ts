import { describe, expect, it } from "vitest";
import { byDay, hrefOf, inFilter, isOpenNeed, sampleFeed, toneOf, unreadOf, type FeedItem } from "./feed";

const at = (iso: string) => new Date(iso).toISOString();
const ready: FeedItem = { id: "r", type: "ready", group: "needs", at: at("2026-12-15T18:00:00"), ticketId: "t1", open: true };

describe("activity feed rules", () => {
  it("marks: open finish = waiting, paid = good, cancel/refund = bad, booking = plain dot", () => {
    expect(toneOf(ready)).toBe("watch");
    expect(toneOf({ ...ready, open: false })).toBe("good");
    expect(toneOf({ ...ready, type: "cancel", group: "bookings" })).toBe("bad");
    expect(toneOf({ ...ready, type: "paid", group: "money", refunded: true })).toBe("bad");
    expect(toneOf({ ...ready, type: "booking", group: "bookings" })).toBe("info");
  });
  it("taps: desk charges an open finish, tech opens their own pages", () => {
    expect(hrefOf(ready, false)).toBe("/checkout/t1?pay=1&from=/activity");
    expect(hrefOf({ ...ready, open: false }, false)).toBe("/checkout/t1");
    expect(hrefOf(ready, true)).toBe("/t/ticket/t1");
    const b: FeedItem = { id: "b", type: "booking", group: "bookings", at: ready.at, apptId: "a1", start: "2026-12-16T17:00:00.000Z" };
    expect(hrefOf(b, false)).toBe("/calendar?view=day&d=2026-12-16&appt=a1");
    expect(hrefOf(b, true)).toBe("/t/schedule?open=a1");
    const sys: FeedItem = { id: "s", type: "system", group: "system", at: ready.at };
    expect(hrefOf(sys, false)).toBe("/settings/notifications");
    expect(hrefOf(sys, true)).toBeUndefined();
  });
  it("filters, needs, unread", () => {
    const list = sampleFeed(false);
    expect(list.filter((x) => inFilter(x, "all"))).toHaveLength(list.length);
    expect(list.filter((x) => inFilter(x, "money")).every((x) => x.group === "money")).toBe(true);
    expect(list.filter(isOpenNeed).map((x) => x.id)).toEqual(["s1"]);
    expect(unreadOf(list, null)).toBe(list.length);
    const mid = list[3]!.at;
    expect(unreadOf(list, mid)).toBe(3);
  });
  it("groups by day, newest first", () => {
    const a = { ...ready, id: "a", at: at("2026-12-15T09:00:00") };
    const b = { ...ready, id: "b", at: at("2026-12-15T20:00:00") };
    const c = { ...ready, id: "c", at: at("2026-12-14T10:00:00") };
    const g = byDay([a, c, b]);
    expect(g.map((x) => x.items.map((i) => i.id))).toEqual([["b", "a"], ["c"]]);
    expect(g[0]!.day).toBe("2026-12-15");
  });
  it("techs never get owner alerts in the sample", () => {
    expect(sampleFeed(true).some((x) => x.group === "system")).toBe(false);
  });
});
