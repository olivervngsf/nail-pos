import { describe, expect, it } from "vitest";
import type { ClientRow } from "@/lib/clients";
import { daysAgo, narrow, readCols, readSort, sortRows, statusOf, summary, techsOf } from "./clientsView";

const r = (o: Partial<ClientRow>): ClientRow => ({ id: o.name ?? "x", name: "", phone: "+14085550100", tag: null, visits: 0, last_visit: null,
  usual_service: null, usual_staff: null, gap_days: null, care: false, gift_cents: 0, spent: 0, ...o });
const rows = [
  r({ name: "Lan", tag: "regular", visits: 10, last_visit: "2026-12-10T18:00:00Z", usual_staff: "Kim", spent: 128400 }),
  r({ name: "Mai", tag: "lost", visits: 6, last_visit: "2026-10-20T18:00:00Z", usual_staff: "Tuan", spent: 40000 }),
  r({ name: "Jen", tag: "new", visits: 1, last_visit: "2026-12-12T18:00:00Z", usual_staff: "Kim", spent: 4500, phone: null }),
  r({ name: "Ana", visits: 0 }),
];

describe("clients table", () => {
  it("narrows by view, last visit range, tech and spent", () => {
    expect(narrow(rows, "nophone", {}).map((x) => x.name)).toEqual(["Jen"]);
    expect(narrow(rows, "all", { from: "2026-12-01", to: "2026-12-31" }).map((x) => x.name)).toEqual(["Lan", "Jen"]);
    expect(narrow(rows, "all", { to: "2026-11-01" }).map((x) => x.name)).toEqual(["Mai"]);
    expect(narrow(rows, "all", { tech: "Kim", spentOver: 30000 }).map((x) => x.name)).toEqual(["Lan"]);
  });
  it("sorts with empty values last both ways", () => {
    expect(sortRows(rows, { key: "last", desc: true }).map((x) => x.name)).toEqual(["Jen", "Lan", "Mai", "Ana"]);
    expect(sortRows(rows, { key: "last", desc: false }).map((x) => x.name)).toEqual(["Mai", "Lan", "Jen", "Ana"]);
    expect(sortRows(rows, { key: "spent", desc: true })[0].name).toBe("Lan");
    expect(sortRows(rows, { key: "name", desc: false }).map((x) => x.name)).toEqual(["Ana", "Jen", "Lan", "Mai"]);
  });
  it("sums the footer and lists techs", () => {
    expect(summary(rows)).toEqual({ count: 4, avgVisits: 4, spent: 172900 });
    expect(summary([])).toEqual({ count: 0, avgVisits: 0, spent: 0 });
    expect(techsOf(rows)).toEqual(["Kim", "Tuan"]);
  });
  it("gives one status per row", () => {
    const now = new Date("2026-12-11T18:00:00Z");
    expect(statusOf(rows[1], now)).toEqual({ kind: "slipping", days: 52 });
    expect(statusOf(rows[2], now)).toEqual({ kind: "nophone" });
    expect(statusOf(rows[0], now)).toEqual({ kind: "regular" });
    expect(statusOf(rows[3], now)).toBeNull();
    expect(daysAgo(null)).toBeNull();
  });
  it("reads saved columns + sort safely", () => {
    expect(readCols('["care","phone","bogus"]')).toEqual(["phone", "care"]);
    expect(readCols("oops")).toHaveLength(8);
    expect(readSort('{"key":"spent","desc":false}')).toEqual({ key: "spent", desc: false });
    expect(readSort('{"key":"nope"}')).toEqual({ key: "last", desc: true });
  });
});
