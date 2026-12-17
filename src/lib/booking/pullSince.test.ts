import { describe, expect, it } from "vitest";
import { FULL_PULL_MS, OVERLAP_MS, sinceFor } from "./pullSince";

describe("sinceFor (calendar asks only what changed)", () => {
  const at = "2026-12-17T20:00:00.000Z";
  const now = Date.parse(at) + 10_000;
  it("first look = everything", () => expect(sinceFor(undefined, now)).toBeNull());
  it("after that = changed since the last answer, minus the overlap", () =>
    expect(sinceFor({ at, full: now - 60_000 }, now)).toBe(new Date(Date.parse(at) - OVERLAP_MS).toISOString()));
  it("a full re-read every few minutes, so nothing can drift", () => {
    expect(sinceFor({ at, full: now - FULL_PULL_MS }, now)).toBeNull();
    expect(sinceFor({ at, full: now - FULL_PULL_MS + 1 }, now)).not.toBeNull();
  });
});
