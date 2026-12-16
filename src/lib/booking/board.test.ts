import { describe, expect, it } from "vitest";
import { liveBoard, mmss, stillInChair, waitLabel } from "./board";
import type { Appt } from "./appts";

const day = "2026-11-18";
const iso = (h: number, m = 0) => new Date(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`).toISOString();
const ap = (id: string, staffId: string, h0: number, m0: number, h1: number, m1: number, extra: Partial<Appt> = {}): Appt => ({
  id, salonId: "s", staffId, start: iso(h0, m0), end: iso(h1, m1), client: { name: id, phone: "" }, services: [], status: "booked", source: "phone", note: "", updatedAt: "", ...extra });
const staff = [
  { id: "kim", name: "Kim", clockedIn: true, turns: 3 },
  { id: "vy", name: "Vy", clockedIn: true, turns: 1 },
  { id: "linh", name: "Linh", clockedIn: true, turns: 2 },
  { id: "tuan", name: "Tuan", clockedIn: false, turns: 0 },
  { id: "mai", name: "Mai", clockedIn: true, turns: 0 },
];
const now = 12 * 3600; // 12:00

describe("live board", () => {
  it("puts busy first (least time left), then breaks, next up, free (fewest turns), not in", () => {
    const rows = liveBoard(staff, [
      ap("a1", "kim", 11, 30, 12, 30, { status: "arrived", ticketId: "t" }),      // 30 min left
      ap("a2", "linh", 11, 45, 12, 10, { status: "arrived", ticketId: "t2" }),    // 10 min left
      ap("b1", "mai", 11, 50, 12, 20, { status: "blocked" }),                      // on a break
      ap("a3", "vy", 12, 10, 13, 0),                                              // next up in 10 min
    ], now);
    expect(rows.map((r) => [r.name, r.state])).toEqual([["Linh", "busy"], ["Kim", "busy"], ["Mai", "break"], ["Vy", "soon"], ["Tuan", "out"]]);
    expect(rows[1].secs).toBe(30 * 60);
    expect(rows[1].pct).toBe(50);
    expect(rows[3].secs).toBe(10 * 60);
  });
  it("free: next booking later on, or free rest of day; time up = ready for bill = free; late = negative", () => {
    const rows = liveBoard(staff.slice(0, 3), [
      ap("a1", "kim", 11, 0, 11, 50, { status: "arrived", ticketId: "t" }),       // time's up: ready for bill
      ap("a2", "vy", 14, 0, 15, 0),
      ap("a3", "linh", 11, 50, 12, 40),                                           // 10 min late, not checked in
    ], now);
    expect(rows.map((r) => [r.name, r.state])).toEqual([["Linh", "soon"], ["Vy", "free"], ["Kim", "free"]]);   // free: fewest turns first
    expect(rows[0].secs).toBe(-600);
    expect(rows[1].nextAt).toBe(14 * 3600);
    expect(rows[2].nextAt).toBeNull();
  });
  it("tech tapped Finish = free now, even before the booked end (Ready to pay)", () => {
    const rows = liveBoard(staff.slice(0, 1), [ap("a1", staff[0].id, 11, 30, 12, 30, { status: "arrived", ticketId: "t", readyAt: "x" })], now);
    expect(rows[0].state).toBe("free");
  });
  it("formats countdowns and waits", () => {
    expect(mmss(754)).toBe("12:34");
    expect(mmss(-190)).toBe("+3:10");
    expect(mmss(3725)).toBe("1:02:05");
    expect(waitLabel(36)).toBe("36m");
    expect(waitLabel(65)).toBe("1h 05m");
  });
  it("a paid or finished ticket never shows as busy (Dec 15: Paid ticket still showed a running timer)", () => {
    const appts = [
      ap("paid", "kim", 11, 30, 13, 0, { status: "arrived", ticketId: "t1", ticketStatus: "paid", readyAt: null }),
      ap("fin", "vy", 11, 30, 13, 0, { status: "arrived", ticketId: "t2", ticketStatus: "open", readyAt: iso(11, 50) }),
      ap("run", "linh", 11, 30, 13, 0, { status: "arrived", ticketId: "t3", ticketStatus: "open" }),
    ];
    const rows = liveBoard(staff.slice(0, 3), appts, now);
    expect(Object.fromEntries(rows.map((r) => [r.name, r.state]))).toEqual({ Kim: "free", Vy: "free", Linh: "busy" });
    // this device's copy wins: paid here before the server knows, or Finish tapped here
    const peek = (id: string) => (id === "t3" ? { status: "paid" } : undefined);
    expect(liveBoard(staff.slice(2, 3), [appts[2]], now, peek)[0].state).toBe("free");
    expect(stillInChair(appts[2], () => ({ status: "open", readyAt: iso(11, 55) }))).toBe(false);
    expect(stillInChair(appts[2])).toBe(true);
  });
});
