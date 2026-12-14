import { describe, expect, it } from "vitest";
import { countParts, countText } from "./motion";

describe("numbers count up (Polish P7)", () => {
  it("keeps money shape while counting", () => {
    const p = countParts("$1,284.50")!;
    expect(p.n).toBe(1284.5);
    expect(countText(p, 0)).toBe("$0.00");
    expect(countText(p, 642.25)).toBe("$642.25");
    expect(countText(p, p.n)).toBe("$1,284.50");
  });
  it("percent, minutes and words around it", () => {
    expect(countText(countParts("38%")!, 19)).toBe("19%");
    expect(countText(countParts("Paid $96.00 by card")!, 48)).toBe("Paid $48.00 by card");
    expect(countText(countParts("12 min")!, 6.4)).toBe("6 min");
  });
  it("never counts times, dates, zero or words", () => {
    expect(countParts("9:15 AM")).toBeNull();
    expect(countParts("12/14")).toBeNull();
    expect(countParts("$0.00")).toBeNull();
    expect(countParts("—")).toBeNull();
  });
});
