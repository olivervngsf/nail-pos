import { describe, expect, it } from "vitest";
import { actionOf, byDay, foldFeed, hrefOf, iconOf, inFilter, isOpenCheckin, isOpenNeed, sampleFeed, toneOf, unreadOf, type FeedItem } from "./feed";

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
    expect(list.filter((x) => isOpenNeed(x)).map((x) => x.id)).toEqual(["s1", "s2"]);
    expect(list.filter((x) => inFilter(x, "needs")).map((x) => x.id)).toEqual(["s1", "s2"]); // yesterday's Ngoc is history
    expect(unreadOf(list, null)).toBe(list.length);
    const mid = list[3]!.at;
    expect(unreadOf(list, mid)).toBe(4);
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
  it("icons: person = here, ticket = finished not paid, $ = paid, ✕ = cancel/refund, ! = owner alert", () => {
    expect(iconOf({ ...ready, type: "checkin" })).toBe("here");
    expect(iconOf(ready)).toBe("fin");
    expect(iconOf({ ...ready, type: "moved" })).toBe("move");
    expect(iconOf({ ...ready, type: "paid" })).toBe("paid");
    expect(iconOf({ ...ready, type: "paid", refunded: true })).toBe("cxl");
    expect(iconOf({ ...ready, type: "booking" })).toBe("book");
    expect(iconOf({ ...ready, type: "cancel" })).toBe("cxl");
    expect(iconOf({ ...ready, type: "system", group: "system" })).toBe("warn");
  });
  it("fold: a paid ticket's finish joins the paid row; an unpaid finish stays", () => {
    const fin: FeedItem = { ...ready, id: "f", open: false, at: at("2026-12-15T17:00:00") };
    const paid: FeedItem = { id: "p", type: "paid", group: "money", at: at("2026-12-15T17:18:00"), ticketId: "t1", cents: 4500 };
    const other: FeedItem = { ...ready, id: "o", ticketId: "t2" };
    const out = foldFeed([paid, fin, other]);
    expect(out.map((x) => x.id)).toEqual(["p", "o"]);
    expect(out[0].finishedAt).toBe(fin.at);
  });
  it("shortcuts: desk Charge / Seat / Receipt, tech Start; everything else = the row itself", () => {
    expect(actionOf(ready, false)).toMatchObject({ key: "charge", main: true });
    expect(actionOf(ready, true)).toBeNull();
    const here: FeedItem = { id: "h", type: "checkin", group: "bookings", at: ready.at, apptId: "a1", start: ready.at };
    const now = new Date(ready.at).getTime();
    expect(actionOf(here, false, now)?.key).toBe("seat");
    expect(actionOf(here, true, now)?.key).toBe("start");
    expect(actionOf({ id: "p", type: "paid", group: "money", at: ready.at, ticketId: "t1" }, false)?.key).toBe("receipt");
    expect(actionOf({ id: "b", type: "booking", group: "bookings", at: ready.at, apptId: "a1", start: ready.at }, false)).toBeNull();
  });
  it("old or handled check-ins never ask for Start and never count as Needs me", () => {
    const now = new Date("2026-12-17T12:00:00").getTime();
    const here: FeedItem = { id: "h", type: "checkin", group: "needs", at: at("2026-12-17T10:00:00"), apptId: "a1", start: at("2026-12-17T10:05:00") };
    expect(isOpenCheckin(here, now)).toBe(true);
    const old = { ...here, at: at("2026-12-16T10:00:00"), start: at("2026-12-16T10:05:00") };
    expect(isOpenCheckin(old, now)).toBe(false);
    expect(actionOf(old, true, now)).toBeNull();
    expect(isOpenNeed(old, now)).toBe(false);
    expect(inFilter(old, "needs", now)).toBe(false);
    expect(inFilter(old, "bookings", now)).toBe(true);
    const started = { ...here, handled: true, ticketId: "t9" };
    expect(actionOf(started, true, now)).toBeNull();
    expect(isOpenNeed(started, now)).toBe(false);
    expect(isOpenCheckin({ ...here, status: "no_show" }, now)).toBe(false);
  });
  it("fold visits: booked + here + finished + paid of one booking = ONE row with its steps", () => {
    const b: FeedItem = { id: "b", type: "booking", group: "bookings", at: at("2026-12-14T09:00:00"), apptId: "a1" };
    const h: FeedItem = { id: "h", type: "checkin", group: "bookings", at: at("2026-12-15T11:11:00"), apptId: "a1", handled: true, ticketId: "t1" };
    const f: FeedItem = { ...ready, id: "f", open: false, apptId: "a1", at: at("2026-12-15T11:25:00") };
    const p: FeedItem = { id: "p", type: "paid", group: "money", at: at("2026-12-15T11:26:00"), ticketId: "t1", apptId: "a1", cents: 4500 };
    const mv: FeedItem = { id: "m", type: "moved", group: "bookings", at: at("2026-12-14T10:00:00"), apptId: "a1" };
    const lone: FeedItem = { id: "l", type: "booking", group: "bookings", at: at("2026-12-14T08:00:00"), apptId: "a2" };
    const out = foldFeed([p, f, h, mv, b, lone]);
    expect(out.map((x) => x.id)).toEqual(["p", "m", "l"]);
    expect(out[0].steps?.map((s) => s.k)).toEqual(["book", "here", "fin", "paid"]);
    // still here, not started: the check-in row is the visit and keeps its Start
    const open = foldFeed([{ ...h, handled: false, ticketId: undefined, group: "needs" }, b]);
    expect(open.map((x) => x.id)).toEqual(["h"]);
    expect(open[0].steps?.map((s) => s.k)).toEqual(["book", "here"]);
  });
});
