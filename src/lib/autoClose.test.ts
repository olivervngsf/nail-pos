import { describe, expect, it } from "vitest";
import { ALERT_MS, leftAfter } from "./autoClose";
import { LEAVERS } from "./motion";

describe("alerts close by themselves", () => {
  it("stays 8 s", () => expect(ALERT_MS).toBe(8000));
  it("pausing keeps the time that was left", () => {
    expect(leftAfter(8000, 3000)).toBe(5000);
    expect(leftAfter(8000, 9000)).toBe(0);
    expect(leftAfter(8000, -50)).toBe(8000);
  });
  it("every alert slides out when it leaves", () => {
    const kind = (sel: string) => LEAVERS.find((l) => l.sel === sel)?.kind;
    expect(kind(".rd-one")).toBe("right");
    expect(kind(".rd-stack")).toBe("right");
    expect(kind(".ci-one")).toBe("up");
    expect(kind(".ci-stack")).toBe("up");
    expect(kind(".tk-news")).toBe("down");
  });
});
