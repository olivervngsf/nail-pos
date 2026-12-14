import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/offline/outbox", () => ({ registerHandler: () => {} }));
vi.mock("@/lib/auth", () => ({ rpc: async () => ({}) }));
import { alreadyOn, clashMin, groupLines, nameOk, nudgeEnd, stretchEnd } from "./techTicket";

const M = 60_000;
const t0 = Date.parse("2026-12-14T22:00:00Z");

describe("tech ticket rules", () => {
  it("custom names need 2+ letters", () => {
    expect(nameOk("1")).toBe(false);
    expect(nameOk(" a ")).toBe(false);
    expect(nameOk("Gem")).toBe(true);
    expect(nameOk("Đá 2")).toBe(true);
    expect(nameOk("x".repeat(61))).toBe(false);
  });

  it("same service twice = one row ×2, newest id first", () => {
    const g = groupLines([
      { id: "a", name: "Fill", cents: 4000, service_id: "s1" },
      { id: "b", name: "Gel", cents: 1500, service_id: "s2" },
      { id: "c", name: "Fill", cents: 4000, service_id: "s1", pending: true },
    ]);
    expect(g).toHaveLength(2);
    expect(g[0]).toMatchObject({ name: "Fill", count: 2, cents: 8000, ids: ["c", "a"], pending: true });
    expect(alreadyOn([{ id: "a", name: "Fill", cents: 4000, service_id: "s1" }], { id: "s1", name: "Fill" })).toBe(true);
    expect(alreadyOn([{ id: "a", name: "Fill", cents: 4000, service_id: "s1" }], { id: "s2", name: "Gel" })).toBe(false);
  });

  it("−15 never goes before now; +15 stops at 8h", () => {
    const start = t0 - 30 * M, end = t0 + 10 * M;
    expect(nudgeEnd(end, 15, start, t0)).toBe(end + 15 * M);
    expect(nudgeEnd(end, -15, start, t0)).toBeNull();
    expect(nudgeEnd(t0 + 40 * M, -15, start, t0)).toBe(t0 + 25 * M);
    expect(nudgeEnd(start + 8 * 60 * M, 15, start, t0)).toBeNull();
  });

  it("adding a service adds its minutes; removing never ends before now", () => {
    const start = t0 - 30 * M, end = t0 + 30 * M;
    expect(stretchEnd(end, 30, start, t0)).toBe(end + 30 * M);
    expect(stretchEnd(end, -60, start, t0)).toBe(t0);
  });

  it("warns how far it runs into the next client", () => {
    expect(clashMin(t0, { start: new Date(t0 + 10 * M).toISOString() })).toBe(0);
    expect(clashMin(t0 + 20 * M, { start: new Date(t0 + 10 * M).toISOString() })).toBe(10);
    expect(clashMin(t0, null)).toBe(0);
  });
});
