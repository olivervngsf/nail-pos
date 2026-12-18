import { describe, expect, it } from "vitest";
import { DEMO_SALON_ID, isDemoSalon } from "@/lib/demoSalon";
import { income, sampleOverview } from "./health";
import { brief, healthReason, lastCheckin, stageMeta, stageOf, tableTotals, today, todosFor, viewCounts, viewRows } from "./today";

const NOW = "2026-12-17T18:00:00.000Z";
const o = sampleOverview(NOW);
const by = (id: string) => o.salons.find((s) => s.salon_id === id)!;

describe("stage", () => {
  it("names where each salon is", () => {
    expect(stageOf(by("s-vy"))).toBe("invited");
    expect(stageOf(by("s-kim"))).toBe("setup");
    expect(stageOf(by("s-cosmo"))).toBe("paying");
    expect(stageOf(by("s-happy"))).toBe("late");
    expect(stageOf(by("s-bella"))).toBe("pilot");
  });
  it("setting up shows the step, never a problem", () => {
    expect(stageMeta(by("s-kim"), NOW)).toMatchObject({ label: "Setting up", sub: "Step 3 of 3" });
  });
});

describe("today", () => {
  it("one to-do per salon, bad first, each with a verb button", () => {
    const t = today(o);
    const ids = t.open.map((x) => x.salon_id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(t.open[0].level).toBe("bad");
    expect(t.open.every((x) => x.verb && !/^(OK|Submit|Yes|No)$/.test(x.verb))).toBe(true);
  });
  it("Stripe payouts paused beats everything for Happy Nails", () => {
    expect(todosFor(by("s-happy"), NOW)[0]).toMatchObject({ kind: "stripe_payouts", act: "call", verb: "Call Minh" });
  });
  it("an overdue next step is a bad to-do", () => {
    expect(today(o).open.find((x) => x.salon_id === "s-kim")).toMatchObject({ kind: "need", level: "bad", verb: "Mark done" });
  });
  it("a ticked to-do moves to done and the next one shows", () => {
    // Lotus: devices_offline was ticked by Oliver in the sample, so the next thing (pilot ending) shows instead.
    const t = today(o);
    expect(t.done.find((d) => d.salon_id === "s-lotus")).toMatchObject({ kind: "devices_offline", by: "Oliver" });
    expect(t.open.find((x) => x.salon_id === "s-lotus")).toMatchObject({ kind: "pilot_end", verb: "Call Hoa" });
    const t2 = today({ ...o, handled: [...o.handled, { salon_id: "s-lotus", kind: "pilot_end", at: NOW, by: "Elang" }] });
    expect(t2.open.find((x) => x.salon_id === "s-lotus")).toMatchObject({ kind: "checkin", act: "checkin" });
  });
  it("a check-in logged today counts as done", () => {
    const t = today(o);
    expect(t.done.some((d) => d.salon_id === "s-happy" && d.kind === "checkin")).toBe(true);
  });
  it("brief says it in one line", () => {
    expect(brief(o)).toMatch(/need.*you now/);
    expect(brief(o)).toMatch(/\$49\/mo from 1 paying salon/);
  });
});

describe("views + totals", () => {
  it("counts each preset view", () => {
    const c = viewCounts(o);
    expect(c.all).toBe(6);
    expect(c.setup).toBe(2);
    expect(c.paying).toBe(2);
    expect(c.pilot).toBe(2);
  });
  it("needs you = only salons with a to-do today or a red check", () => {
    const ids = new Set(today(o).open.map((t) => t.salon_id));
    const quiet = { ...o, salons: o.salons.map((s) => ({ ...s })), handled: [] };
    expect(viewCounts(o).needs).toBeGreaterThanOrEqual(ids.size);
    // A watch-only salon with nothing to do today stays out.
    const watchOnly = viewRows(quiet, "all").filter((r) => r.tone !== "bad" && !ids.has(r.s.salon_id));
    for (const r of watchOnly) expect(viewRows(quiet, "needs").some((x) => x.s.salon_id === r.s.salon_id)).toBe(false);
  });
  it("totals row adds people and money", () => {
    const t = tableTotals(viewRows(o, "all"));
    expect(t).toMatchObject({ salons: 6, people: 42, paying: 1, cents: 4900 });
  });
  it("last check-in reads like a person", () => {
    expect(lastCheckin(by("s-cosmo"), NOW).text).toBe("3 days ago · Elang");
    expect(lastCheckin(by("s-lotus"), NOW).due).toBe(true);
    expect(lastCheckin(by("s-vy"), NOW)).toEqual({ text: "Never", due: false });
  });
  it("health shows one short reason", () => {
    const rows = viewRows(o, "all");
    const r = (id: string) => rows.find((x) => x.s.salon_id === id)!;
    expect(healthReason(r("s-happy"), NOW)).toBe("Stripe paused payouts");
    expect(healthReason(r("s-bella"), NOW)).not.toContain(" · Stripe");
    expect(healthReason(r("s-cosmo"), NOW)).toBe("All good");
  });
});

describe("Lotus Demo Nails (sales demo, kept on live for good)", () => {
  const demo = { ...by("s-happy"), salon_id: DEMO_SALON_ID, salon_name: "Lotus Demo Nails" };
  const withDemo = { ...o, salons: [...o.salons, demo] };
  it("shows as Demo, never as a problem", () => {
    expect(stageOf(demo)).toBe("demo");
    expect(stageMeta(demo, NOW).label).toBe("Demo");
    expect(todosFor(demo, NOW)).toEqual([]);
    expect(today(withDemo).open.some((t) => t.salon_id === DEMO_SALON_ID)).toBe(false);
    expect(viewRows(withDemo, "needs").some((r) => r.s.salon_id === DEMO_SALON_ID)).toBe(false);
  });
  it("never counts as our money", () => {
    const paid = { ...by("s-cosmo"), salon_id: DEMO_SALON_ID };
    expect(income({ ...o, salons: [paid] }).paid).toBe(0);
    expect(isDemoSalon(DEMO_SALON_ID)).toBe(true);
    expect(isDemoSalon(by("s-cosmo").salon_id)).toBe(false);
  });
});
