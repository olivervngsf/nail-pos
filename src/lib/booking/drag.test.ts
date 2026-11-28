import { describe, expect, it } from "vitest";
import { clashes, durParts, seatsNow } from "./drag";

describe("drag details", () => {
  it("splits minutes into hours + minutes", () => {
    expect(durParts(45)).toEqual({ h: 0, m: 45 });
    expect(durParts(60)).toEqual({ h: 1, m: 0 });
    expect(durParts(75)).toEqual({ h: 1, m: 15 });
  });
  it("finds a clash on the same tech only, leaving the dragged booking out", () => {
    const items = [{ id: "a", staffId: "kim", start: 600, end: 660 }, { id: "b", staffId: "vy", start: 600, end: 660 }];
    expect(clashes(items, "kim", 630, 675)).toBe(true);
    expect(clashes(items, "kim", 660, 700)).toBe(false);          // touching ends is fine
    expect(clashes(items, "kim", 630, 675, "a")).toBe(false);     // itself doesn't count
    expect(clashes(items, null, 600, 700)).toBe(false);
  });
  it("seat now = today and within 10 min", () => {
    expect(seatsNow(605, 600, true)).toBe(true);
    expect(seatsNow(615, 600, true)).toBe(false);
    expect(seatsNow(560, 600, false)).toBe(false);
  });
});
