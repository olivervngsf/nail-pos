import { describe, expect, it } from "vitest";
import { isDemoPhone, readPass } from "./demoLock";
import { makePass, passOk } from "./server/demoPass";

describe("demo logins lock", () => {
  it("knows the demo number block", () => {
    expect(isDemoPhone("15550100001")).toBe(true);
    expect(isDemoPhone("+1 (555) 010-0008")).toBe(true);
    expect(isDemoPhone("555-010-0009")).toBe(true);
    expect(isDemoPhone("+14085550100")).toBe(false);
    expect(isDemoPhone("5550110001")).toBe(false);
    expect(isDemoPhone(null)).toBe(false);
  });
  it("reads a saved pass only while in date", () => {
    expect(readPass(JSON.stringify({ exp: 2000, sig: "x" }), 1000)).toEqual({ exp: 2000, sig: "x" });
    expect(readPass(JSON.stringify({ exp: 500, sig: "x" }), 1000)).toBeNull();
    expect(readPass("nope")).toBeNull();
    expect(readPass(null)).toBeNull();
  });
  it("signs a pass only the server can make", () => {
    process.env.DEMO_PASS_SECRET = "test-secret";
    const now = Date.now();
    const p = makePass(now)!;
    expect(passOk(p, now)).toBe(true);
    expect(passOk({ ...p, exp: p.exp + 1000 }, now)).toBe(false); // stretched time
    expect(passOk({ ...p, sig: p.sig.slice(1) + "A" }, now)).toBe(false); // made up
    expect(passOk(p, p.exp + 1)).toBe(false); // ran out
    process.env.DEMO_PASS_SECRET = "other";
    expect(passOk(p, now)).toBe(false);
  });
});
