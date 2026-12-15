import { describe, expect, it } from "vitest";
import { canMove, colCents, forStaff, nextStage, todayBoard } from "./todayBoard";
import type { Appt } from "./appts";
import type { Ticket } from "@/lib/checkout/ticket";

const day = "2026-12-03";
const iso = (h: number, m = 0, d = day) => new Date(`${d}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`).toISOString();
const ap = (id: string, h0: number, m0: number, h1: number, m1: number, extra: Partial<Appt> = {}): Appt => ({
  id, salonId: "s", staffId: "kim", start: iso(h0, m0), end: iso(h1, m1), client: { name: id, phone: "" },
  services: [{ name: "Gel manicure", minutes: 45, cents: 4000 }], status: "booked", source: "phone", note: "", updatedAt: "", ...extra });
const tk = (id: string, status: Ticket["status"], extra: Partial<Ticket> = {}): Ticket => ({
  id, salonId: "s", status, createdAt: iso(10), tips: {}, note: "", client: { phone: "", name: id },
  lines: [{ id: `${id}-l`, name: "Pedicure", minutes: 45, cents: 4500, staffId: "tuan" }], ...extra });
const now = new Date(iso(12)).getTime();

describe("today board", () => {
  it("tech tapped Finish = To bill right away, first in the column (Ready to pay, Dec 14)", () => {
    const b = todayBoard([
      ap("chair", 11, 30, 12, 30, { status: "arrived", ticketId: "t1" }),
      ap("done", 11, 30, 12, 45, { status: "arrived", ticketId: "t2" }),
      ap("timeup", 11, 0, 11, 54, { status: "arrived", ticketId: "t3" }),
      ap("server", 11, 40, 12, 40, { status: "arrived", ticketId: "t9", readyAt: iso(11, 58), readyBy: "Lan" }),
    ], [tk("t1", "open"), tk("t2", "open", { readyAt: iso(11, 55), readyBy: "Kim" }), tk("t3", "open")], day, now);
    expect(b.chair.map((c) => c.id)).toEqual(["chair"]);
    expect(b.bill.map((c) => c.id)).toEqual(["done", "server", "timeup"]);
    expect(b.bill[0].finishedBy).toBe("Kim");
    expect(b.bill[1].finishedBy).toBe("Lan");                             // no ticket on this device: the booking row says so
    expect(b.bill[2].finishedAt).toBeUndefined();
  });

  it("puts each client in one column", () => {
    const b = todayBoard([
      ap("booked", 13, 30, 14, 15),
      ap("walkin", 11, 50, 12, 35, { source: "walk_in", arrivedAt: iso(11, 42), staffId: null }),
      ap("here", 12, 15, 13, 0, { arrivedAt: iso(11, 56) }),
      ap("chair", 11, 30, 12, 30, { status: "arrived", ticketId: "t1" }),
      ap("timeup", 11, 0, 11, 54, { status: "arrived", ticketId: "t2" }),
      ap("paid", 9, 0, 9, 45, { status: "arrived", ticketId: "t3" }),
      ap("gone", 10, 0, 10, 30, { status: "canceled" }),
      ap("break", 14, 0, 14, 30, { status: "blocked", client: { name: "", phone: "" } }),
      ap("tomorrow", 10, 0, 10, 45, { start: iso(10, 0, "2026-12-04"), end: iso(10, 45, "2026-12-04") }),
    ], [tk("t1", "open"), tk("t2", "open"), tk("t3", "paid", { tips: { tuan: 800 } }), tk("desk", "open"), tk("old", "paid", { createdAt: iso(10, 0, "2026-12-02") })], day, now);
    expect(b.booked.map((c) => c.id)).toEqual(["booked"]);
    expect(b.here.map((c) => c.id)).toEqual(["walkin", "here"]);         // longest wait first
    expect(b.here[0].waitMin).toBe(18);
    expect(b.here[0].walkIn).toBe(true);
    expect(b.chair.map((c) => c.id)).toEqual(["chair"]);
    expect(b.chair[0].minsLeft).toBe(30);
    expect(b.chair[0].pct).toBe(50);
    expect(b.bill.map((c) => c.id)).toEqual(["desk", "timeup"]);         // time up = ready for the bill (calendar rule)
    expect(b.bill[1].overMin).toBe(6);
    expect(b.paid.map((c) => c.id)).toEqual(["t3"]);
    expect(b.paid[0].cents).toBe(5300);                                  // paid = with tip
    expect(b.paid[0].tipCents).toBe(800);
    expect(colCents(b.bill)).toBe(4500 + 4500);                          // ticket lines win over the booking
  });

  it("filters by tech and only allows the real next steps", () => {
    const b = todayBoard([ap("a", 13, 0, 14, 0), ap("w", 11, 0, 11, 45, { source: "kiosk", arrivedAt: iso(11), staffId: null })], [tk("desk", "open")], day, now);
    expect(forStaff(b.booked, "kim")).toHaveLength(1);
    expect(forStaff(b.booked, "tuan")).toHaveLength(0);
    expect(forStaff(b.bill, "tuan")).toHaveLength(1);
    const booked = b.booked[0], walk = b.here[0], desk = b.bill[0];
    expect(canMove(booked, "here")).toBe(true);
    expect(canMove(booked, "chair")).toBe(true);
    expect(canMove(booked, "paid")).toBe(false);
    expect(canMove(walk, "booked")).toBe(false);
    expect(nextStage(booked)).toBe("here");
    expect(nextStage(walk)).toBe("chair");
    expect(nextStage(desk)).toBe("paid");                                // Checkout ticket: Charge only
    expect(canMove(desk, "chair")).toBe(false);
  });
});
