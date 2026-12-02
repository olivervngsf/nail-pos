import { describe, expect, it } from "vitest";
import type { Facts, FactTicket } from "./kpis";
import { addOns, clientMix, dailySales, drivers, grades, heat, ideas, serviceStats, sources, tooEarly, weeksLate } from "./insights";

// Fixed week: Mon Nov 16 2026 … Sun Nov 22 (local time); the week before is the compare period.
const cur = { from: new Date(2026, 10, 16), to: new Date(2026, 10, 23) };
const cmp = { from: new Date(2026, 10, 9), to: new Date(2026, 10, 16) };
let n = 0;
const tk = (d: Date, staff: string, svc: [string, number][], extra: Partial<FactTicket> = {}): FactTicket => ({
  id: `t${n++}`, paidAt: d.toISOString(), client: null, newClient: false, source: null, sales: svc.reduce((a, [, c]) => a + c, 0), tips: 0, fees: 0, giftSold: 0, rebooked: false,
  lines: svc.map(([name, cents]) => ({ staff, cents, kind: "service" as const, name })), ...extra,
});
const at = (day: number, h: number) => new Date(2026, 10, day, h, 10);

function facts(): Facts {
  n = 0;
  const tickets: FactTicket[] = [
    // last week: gel 2 × $45, acrylic 3 × $48
    tk(at(10, 11), "k", [["Gel manicure", 4500]]), tk(at(11, 12), "k", [["Gel manicure", 4500]]),
    tk(at(12, 11), "m", [["Acrylic full set", 4800]]), tk(at(13, 12), "m", [["Acrylic full set", 4800]]), tk(at(14, 11), "m", [["Acrylic full set", 4800]]),
    // this week: gel 4 × (two with a French tip, all Kim), acrylic 1, builder gel new
    tk(at(16, 11), "k", [["Gel manicure", 4500], ["French tip", 700]], { client: "c1", newClient: true, source: "web" }),
    tk(at(17, 11), "k", [["Gel manicure", 4500], ["French tip", 700]], { client: "c2", newClient: true, source: "web" }),
    tk(at(18, 11), "k", [["Gel manicure", 4500]], { client: "c3", newClient: true, source: "google" }),
    tk(at(21, 11), "k", [["Gel manicure", 4500]], { client: "c4" }),
    tk(at(21, 12), "m", [["Acrylic full set", 4800]]),
    tk(at(21, 12), "m", [["Builder gel", 6800]], { client: "c5" }),
  ];
  return { staff: [{ id: "k", name: "Kim" }, { id: "m", name: "Mai" }], tickets, walkins: [], shifts: [], noShows: [],
    visits: [{ client: "c4", at: at(1, 10).toISOString() }, { client: "c4", at: at(5, 10).toISOString() }, { client: "c4", at: at(10, 10).toISOString() }, { client: "c4", at: at(21, 11).toISOString() }],
    giftUsed: [], lost: [{ name: "Jen", textsOk: true }, { name: "Thu", textsOk: false }] };
}

describe("owner insights", () => {
  it("services: sold, share, change and tag vs before", () => {
    const s = serviceStats(facts(), cur, cmp);
    const gel = s.find((x) => x.name === "Gel manicure")!;
    expect(gel).toMatchObject({ sold: 4, cents: 18000, cmpCents: 9000, pct: 100, tag: "rising" });
    expect(gel.techs[0]).toEqual({ name: "Kim", n: 4 });
    expect(s.find((x) => x.name === "Acrylic full set")).toMatchObject({ sold: 1, cents: 4800, pct: -67, tag: "falling" });
    expect(s.find((x) => x.name === "Builder gel")!.tag).toBe("new");
    expect(s.reduce((a, x) => a + x.share, 0)).toBeGreaterThanOrEqual(99);
    expect(s[0].weeks).toHaveLength(8);
  });
  it("what moved sales: biggest changes, ups first", () => {
    const d = drivers(serviceStats(facts(), cur, cmp));
    expect(d[0]).toEqual({ name: "Gel manicure", delta: 9000 });
    expect(d[d.length - 1]).toEqual({ name: "Acrylic full set", delta: -9600 });
  });
  it("heat map counts tickets per weekday + hour and finds a quiet weekday window", () => {
    const h = heat(facts(), cur);
    expect(h.rows).toHaveLength(7);
    expect(h.rows[5].cells[3].n).toBe(2); // Sat 12 PM: 2 tickets
    expect(h.quiet).not.toBeNull();
    expect(h.quiet!.to - h.quiet!.from).toBe(3);
  });
  it("new clients by source, client mix, weeks late", () => {
    expect(sources(facts(), cur)).toEqual([{ source: "web", n: 2 }, { source: "google", n: 1 }]);
    expect(clientMix(facts(), cur)).toEqual({ visits: 6, new: 3, back: 2, regulars: 1, noName: 1 });
    expect(weeksLate(new Date(2026, 10, 1).toISOString(), 14, new Date(2026, 11, 1))).toBe(2);
    expect(weeksLate(undefined, 14, new Date())).toBeNull();
  });
  it("add-on rate per tech and with vs without", () => {
    const a = addOns(facts(), cur);
    expect(a.per[0]).toMatchObject({ name: "Kim", pct: 50 });
    expect(a.team).toBe(33);
    expect(a.avgWith).toBe(5200);
  });
  it("daily series lines up this period with the one before", () => {
    const d = dailySales(facts(), cur, cmp, false);
    expect(d).toHaveLength(7);
    expect(d[0]).toMatchObject({ cents: 5200, cmpCents: 0, tickets: 1 });
  });
  it("ideas come only from facts; grades are plain words", () => {
    const i = ideas(facts(), cur, cmp);
    expect(i.find((x) => x.kind === "bringBack")).toEqual({ kind: "bringBack", n: 2, texts: 1 });
    expect(i.find((x) => x.kind === "addOn")).toMatchObject({ best: "Kim", bestPct: 50 });
    const g = grades(facts(), cur, cmp);
    expect(Object.values(g).every((x) => ["good", "watch", "bad"].includes(x))).toBe(true);
    expect(g.money).toBe("good");
    expect(tooEarly(facts(), cmp)).toBe(false);
    expect(tooEarly(facts(), { from: new Date(2020, 0, 1), to: new Date(2020, 0, 2) })).toBe(true);
  });
});
