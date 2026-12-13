import { describe, expect, it } from "vitest";
import { forRole, prefsFor, roleDefault, smsMonthCents } from "./checkinPrefs";

describe("check-in alert rules", () => {
  it("everyone hears about their own client; only front desk hears about any client by default", () => {
    expect(roleDefault("tech")).toEqual({ mine: true, any: false });
    expect(roleDefault("front_desk")).toEqual({ mine: true, any: true });
    expect(roleDefault("owner").any).toBe(false);
  });
  it("salon pick beats the default, person beats the salon", () => {
    const s = { roles: { tech: { any: true }, manager: { mine: false } }, sms: "off" as const };
    expect(forRole(s, "tech")).toEqual({ mine: true, any: true });
    expect(forRole(s, "manager").mine).toBe(false);
    expect(prefsFor(s, "tech", { any: false, sound: false })).toEqual({ mine: true, any: false, sound: false, buzz: true });
  });
  it("texting price example is plain: 30 a day at 2¢ = $18 a month", () => {
    expect(smsMonthCents(30)).toBe(1800);
  });
});
