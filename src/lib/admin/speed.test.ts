import { describe, expect, it } from "vitest";
import { capacityUsed, jobLines, otherCalls, rangeOf, regressions, sampleSpeed } from "./speed";

describe("admin speed", () => {
  it("groups calls into jobs, worst call wins", () => {
    const l = jobLines([{ fn: "client_list", n: 10, errors: 0, p50: 100, p95: 400 }, { fn: "my_clients", n: 5, errors: 0, p50: 200, p95: 900 }]);
    const s = l.find((x) => x.key === "search")!;
    expect(s.n).toBe(15); expect(s.p95).toBe(900); expect(s.status).toBe("watch");
    expect(l.find((x) => x.key === "numbers")!.status).toBe("wait");
  });
  it("other calls + regressions", () => {
    const d = sampleSpeed(new Date("2026-12-17T18:00:00Z"));
    expect(otherCalls(d.jobs).map((o) => o.fn)).toEqual(["my_alerts"]);
    expect(regressions(jobLines(d.jobs)).map((r) => r.key)).toContain("numbers");
  });
  it("capacity used = busiest hour vs latest test", () => {
    const d = sampleSpeed();
    expect(capacityUsed(d)).toBe(12);   // 4 of 33
    expect(capacityUsed({ ...d, runs: [] })).toBeNull();
  });
  it("ranges: presets and any dates (last day included, order fixed)", () => {
    const now = new Date("2026-12-17T18:00:00Z");
    expect(rangeOf("1h", now).from.toISOString()).toBe("2026-12-17T17:00:00.000Z");
    const c = rangeOf("custom", now, { from: "2026-12-20", to: "2026-12-10" });
    expect(c.to.getTime() - c.from.getTime()).toBe(11 * 86_400_000);
  });
});

import { computeOf, dbAlerts, growthPerDay, type DbHealth } from "./speed";
describe("database health", () => {
  const base: DbHealth = { db_bytes: 50e6, connections: 19, max_connections: 60, salons: 4, logins: 13, tables: [], history: [] };
  it("names the compute size from its connection limit", () => {
    expect(computeOf(60).name).toBe("Micro"); expect(computeOf(120).name).toBe("Medium"); expect(computeOf(240).name).toBe("XL");
  });
  it("disk and connections turn watch then bad", () => {
    const gb = 1024 ** 3;
    expect(dbAlerts(base).map((a) => a.status)).toEqual(["ok", "ok", "wait"]);
    expect(dbAlerts({ ...base, db_bytes: 6.2 * gb })[0].status).toBe("watch");
    expect(dbAlerts({ ...base, db_bytes: 7.4 * gb })[0].status).toBe("bad");
    expect(dbAlerts({ ...base, connections: 45 })[1].status).toBe("watch");
    expect(dbAlerts({ ...base, connections: 55 })[1].status).toBe("bad");
  });
  it("growth needs 3+ days and predicts days until 8 GB", () => {
    expect(growthPerDay([{ day: "2026-12-16", bytes: 1 }, { day: "2026-12-17", bytes: 2 }])).toBeNull();
    const h = [{ day: "2026-11-17", bytes: 0 }, { day: "2026-12-17", bytes: 30 * 100 * 1024 ** 2 }]; // 100 MB a day
    const a = dbAlerts({ ...base, db_bytes: 3000 * 1024 ** 2, history: h })[2];
    expect(a.status).toBe("watch"); expect(a.value).toMatch(/days/);
  });
});
