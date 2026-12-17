import { describe, expect, it } from "vitest";
import { laterToday, dayRows, fmtMins, minsSince, minsUntil, canDrag, floorMin, dropAt, stretchTo } from "./techday";
import type { Appt } from "./appts";

const appt = (id: string, start: string, end: string): Appt => ({
  id, salonId: "s", start: `2026-11-24T${start}:00`, end: `2026-11-24T${end}:00`, services: [], status: "booked", source: "desk", note: "", updatedAt: "",
});
const t = (hm: string) => new Date(`2026-11-24T${hm}:00`).getTime();

describe("tech day rows", () => {
  const list = [appt("b", "11:00", "12:00"), appt("a", "09:00", "10:00"), appt("c", "12:10", "13:00")];

  it("sorts, adds a free gap of 30+ min, none for a short break", () => {
    expect(dayRows(list).map((r) => r.kind === "appt" ? r.a.id : r.kind)).toEqual(["a", "gap", "b", "c"]);
  });

  it("puts the now line before the next client, inside a gap, or at the end", () => {
    expect(dayRows(list, t("08:00")).map((r) => r.kind === "appt" ? r.a.id : r.kind)).toEqual(["now", "a", "gap", "b", "c"]);
    expect(dayRows(list, t("10:15")).map((r) => r.kind === "appt" ? r.a.id : r.kind)).toEqual(["a", "now", "gap", "b", "c"]);
    expect(dayRows(list, t("12:05")).map((r) => r.kind === "appt" ? r.a.id : r.kind)).toEqual(["a", "gap", "b", "now", "c"]);
    expect(dayRows(list, t("15:00")).map((r) => r.kind === "appt" ? r.a.id : r.kind)).toEqual(["a", "gap", "b", "c", "now"]);
  });

  it("no now line on an empty day", () => {
    expect(dayRows([], t("10:00"))).toEqual([]);
  });

  it("minutes and words", () => {
    expect(minsSince("2026-11-24T09:00:00", t("09:25"))).toBe(25);
    expect(minsSince("2026-11-24T09:00:00", t("08:00"))).toBe(0);
    expect(minsUntil("2026-11-24T09:00:00", t("08:20"))).toBe(40);
    expect(fmtMins(45)).toBe("45 min");
    expect(fmtMins(80)).toBe("1h 20 min");
    expect(fmtMins(120)).toBe("2h");
    expect(fmtMins(95, "phút")).toBe("1h 35 phút");
  });
});

describe("lockOf (what a tech may still change)", () => {
  it("paid ticket wins, then started, else free", async () => {
    const { lockOf } = await import("./techday");
    expect(lockOf({ status: "booked", ticketStatus: "paid" })).toBe("paid");
    expect(lockOf({ status: "arrived", ticketStatus: "open" })).toBe("started");
    expect(lockOf({ status: "confirmed" })).toBe(null);
  });
});

import { freeSlots, gridHours, techKind } from "./techday";
describe("my calendar (tech phone PR 3)", () => {
  const base = { status: "booked" as const, end: "2026-11-24T10:00:00" };
  it("block kind matches the desk", () => {
    expect(techKind(base)).toBe("unconf");
    expect(techKind({ ...base, messagedAt: "x" })).toBe("msg");
    expect(techKind({ ...base, status: "confirmed" })).toBe("conf");
    expect(techKind({ ...base, arrivedAt: "x" })).toBe("here");
    expect(techKind({ ...base, status: "arrived" }, t("09:30"))).toBe("chair");
    expect(techKind({ ...base, status: "arrived" }, t("10:05"))).toBe("late");
    expect(techKind({ ...base, status: "arrived", readyAt: "x" }, t("10:05"))).toBe("fin");
    expect(techKind({ ...base, status: "done" })).toBe("paid");
    expect(techKind({ ...base, status: "blocked" })).toBe("blocked");
  });
  it("grid hours stretch to bookings and now", () => {
    expect(gridHours([])).toEqual([9, 19]);
    expect(gridHours([appt("a", "08:15", "09:00"), appt("b", "18:30", "20:10")])).toEqual([8, 21]);
    expect(gridHours([], t("21:30"))).toEqual([9, 22]);
  });
  it("free slots: from now, between bookings, after the last", () => {
    const list = [appt("a", "10:00", "11:00"), appt("b", "11:15", "12:00")];
    const f = freeSlots(list, "2026-11-24", { now: t("09:05"), closeHr: 13 });
    expect(f.map((x) => [new Date(x.from).getHours() * 60 + new Date(x.from).getMinutes(), new Date(x.to).getHours() * 60 + new Date(x.to).getMinutes()]))
      .toEqual([[9 * 60 + 15, 600], [720, 780]]);
  });
});

describe("tech calendar drag (PR 6)", () => {
  const day = "2026-12-14";
  const at = (h: number, m = 0) => new Date(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`).getTime();
  const iso = (h: number, m = 0) => new Date(at(h, m)).toISOString();
  const a = { status: "booked" as const, ticketStatus: null, ticketId: null, arrivedAt: null, start: iso(15) };
  it("only my own upcoming, unstarted bookings move", () => {
    expect(canDrag(a, at(13), true)).toBe(true);
    expect(canDrag(a, at(13), false)).toBe(false);
    expect(canDrag({ ...a, start: iso(12) }, at(13), true)).toBe(false);
    expect(canDrag({ ...a, arrivedAt: iso(14) }, at(13), true)).toBe(false);
    expect(canDrag({ ...a, ticketId: "t1" }, at(13), true)).toBe(false);
    expect(canDrag({ ...a, status: "blocked" as never }, at(13), true)).toBe(false);
  });
  it("floor = now rounded up on today, none on a past day", () => {
    expect(floorMin(day, at(13, 7))).toBe(13 * 60 + 15);
    expect(floorMin(day, at(12, 0) - 86400000)).toBe(0);
    expect(floorMin(day, at(12, 0) + 86400000)).toBeNull();
  });
  it("drop snaps to 15, never before the floor, and says what it runs into", () => {
    const b = { id: "b", start: 900, end: 945 }, vy = { id: "v", start: 840, end: 880 };
    expect(dropAt(b, 37, [vy], 0)).toEqual({ start: 930, end: 975, hits: null });
    expect(dropAt(b, -60, [vy], 0).hits?.id).toBe("v");
    expect(dropAt(b, -600, [], 795).start).toBe(795);
  });
  it("stretch keeps 15 min at least and stops at 8h", () => {
    const b = { id: "b", start: 900, end: 945 };
    expect(stretchTo(b, -60, [], 0).end).toBe(915);
    expect(stretchTo(b, 22, [{ id: "n", start: 960, end: 1000 }], 0)).toEqual({ end: 960, hits: null });
    expect(stretchTo(b, 30, [{ id: "n", start: 960, end: 1000 }], 0).hits?.id).toBe("n");
    expect(stretchTo(b, 9999, [], 0).end).toBe(900 + 480);
  });
});

describe("home · later today", () => {
  const ids = (r: ReturnType<typeof laterToday>) => r.rows.map((x) => x.kind === "appt" ? x.a.id : `gap ${new Date(x.from).toTimeString().slice(0, 5)}-${new Date(x.to).toTimeString().slice(0, 5)}`);
  const hero = appt("h", "10:00", "11:00");
  const day = [hero, appt("a", "11:00", "11:45"), appt("b", "12:30", "13:15"), appt("c", "13:20", "14:00"), appt("d", "15:00", "16:00"), appt("e", "16:00", "17:00")];

  it("next 3 after the hero, free time of 30+ min between them, the rest counted", () => {
    const r = laterToday(day, hero, t("09:40"));
    expect(ids(r)).toEqual(["a", "gap 11:45-12:30", "b", "c"]);
    expect(r.more).toBe(2);
  });

  it("free time between the hero and the first one; a break counts as busy", () => {
    const brk = { ...appt("x", "12:00", "12:30"), status: "blocked" as const };
    const r = laterToday([hero, brk, appt("b", "13:00", "13:30")], hero, t("09:40"));
    expect(ids(r)).toEqual(["gap 11:00-12:00", "gap 12:30-13:00", "b"]);
    expect(r.more).toBe(0);
  });

  it("skips gone, past, checked-in and the hero; free time starts at now", () => {
    const gone = { ...appt("g", "12:00", "13:00"), status: "canceled" as const };
    const here = { ...appt("i", "11:00", "11:30"), arrivedAt: "2026-11-24T10:55:00" };
    const r = laterToday([appt("p", "08:00", "09:00"), gone, here, appt("z", "14:00", "15:00")], null, t("11:40"));
    expect(ids(r)).toEqual(["gap 11:45-14:00", "z"]);
  });

  it("nothing left = no rows", () => {
    expect(laterToday([hero], hero, t("09:00"))).toEqual({ rows: [], more: 0 });
  });
});
