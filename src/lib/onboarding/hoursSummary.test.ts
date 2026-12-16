import { describe, expect, it } from "vitest";
import { defaultHours, hoursSummary } from "./data";

describe("hoursSummary", () => {
  it("joins days in a row with the same hours", () => {
    expect(hoursSummary(defaultHours())).toBe("Mon–Sat 9:00 AM–7:00 PM · Sun 10:00 AM–5:00 PM");
  });
  it("says closed days and keeps the week order", () => {
    const h = defaultHours().map((d) => (d.day === "Mon" || d.day === "Tue" ? { ...d, on: false } : d));
    expect(hoursSummary(h, (d) => d, "Closed")).toBe("Mon–Tue Closed · Wed–Sat 9:00 AM–7:00 PM · Sun 10:00 AM–5:00 PM");
  });
});
