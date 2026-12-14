import { describe, expect, it } from "vitest";
import { liveTiming, pollEvery } from "./live";

describe("live pull timing", () => {
  it("polls slowly while the bell works, quickly while it is down", () => {
    expect(pollEvery(true)).toBe(60_000);
    expect(pollEvery(false)).toBe(5_000);
  });
  it("one pull for a burst of bells, well under a second", () => {
    expect(liveTiming.debounceMs).toBeLessThan(1000);
  });
});
