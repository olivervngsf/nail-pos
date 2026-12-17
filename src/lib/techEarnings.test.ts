import { describe, expect, it } from "vitest";
import { canGoForward, demoLines, latestTickets, earnPresets, linesByDay, rangeDays, shiftRange } from "./techEarnings";

const today = "2026-12-14";

describe("tech earnings dates", () => {
  it("counts days with both ends", () => {
    expect(rangeDays({ from: today, to: today })).toBe(1);
    expect(rangeDays({ from: "2026-12-08", to: "2026-12-14" })).toBe(7);
  });
  it("steps one day back and forward, never past today", () => {
    expect(shiftRange({ from: today, to: today }, -1, today)).toEqual({ from: "2026-12-13", to: "2026-12-13" });
    expect(shiftRange({ from: "2026-12-13", to: "2026-12-13" }, 1, today)).toEqual({ from: today, to: today });
    expect(shiftRange({ from: today, to: today }, 1, today)).toEqual({ from: today, to: today });
    expect(canGoForward({ from: today, to: today }, today)).toBe(false);
  });
  it("steps a week by 7 days", () => {
    expect(shiftRange({ from: "2026-12-01", to: "2026-12-07" }, -1, today)).toEqual({ from: "2026-11-24", to: "2026-11-30" });
  });
  it("steps whole months, incl. this month so far", () => {
    expect(shiftRange({ from: "2026-11-01", to: "2026-11-30" }, -1, today)).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(shiftRange({ from: "2026-12-01", to: today }, -1, today)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(shiftRange({ from: "2026-11-01", to: "2026-11-30" }, 1, today)).toEqual({ from: "2026-12-01", to: today });
    expect(shiftRange({ from: "2026-01-01", to: "2026-01-31" }, -1, today)).toEqual({ from: "2025-12-01", to: "2025-12-31" });
  });
  it("presets cover last month across a year", () => {
    const p = earnPresets("2027-01-05");
    expect(p.find((x) => x.key === "lastMonth")).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(p.find((x) => x.key === "yesterday")).toMatchObject({ from: "2027-01-04", to: "2027-01-04" });
  });
  it("groups tickets by day, newest first", () => {
    const l = (n: number, at: string) => ({ number: n, at, services: "Gel", services_cents: 100, tip_card_cents: 0, tip_cash_cents: 0 });
    const g = linesByDay([l(1, "2026-12-13T18:00:00"), l(2, "2026-12-14T17:00:00"), l(3, "2026-12-14T19:00:00")]);
    expect(g.map((x) => x.day)).toEqual(["2026-12-14", "2026-12-13"]);
    expect(g[0].lines.map((x) => x.number)).toEqual([3, 2]);
  });
  it("test copy spreads tickets over at most 6 days", () => {
    const s = [{ number: 1, at: "2026-11-17T10:00:00", services: "Gel", services_cents: 100, tip_card_cents: 0, tip_cash_cents: 0 }];
    expect(demoLines(s, { from: "2026-12-01", to: today }).length).toBe(6);
    expect(linesByDay(demoLines(s, { from: today, to: today }))[0].day).toBe(today);
  });
});

describe("home · today's tickets", () => {
  const l = (n: number, at: string) => ({ number: n, at, services: "Gel", services_cents: 3500, tip_card_cents: 0, tip_cash_cents: 0 });
  it("newest first, cap, rest counted", () => {
    const r = latestTickets([l(1, "2026-12-17T09:00:00Z"), l(3, "2026-12-17T13:00:00Z"), l(2, "2026-12-17T11:00:00Z"), l(4, "2026-12-17T15:00:00Z")]);
    expect(r.rows.map((x) => x.number)).toEqual([4, 3, 2]);
    expect(r.more).toBe(1);
  });
  it("nothing = empty", () => {
    expect(latestTickets(undefined)).toEqual({ rows: [], more: 0 });
  });
});
