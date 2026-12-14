import { describe, expect, it } from "vitest";
import { isNewer, safeToReload, UPDATE } from "./appUpdate";

describe("app update", () => {
  it("only a different, real version counts", () => {
    expect(isNewer("abc", "def")).toBe(true);
    expect(isNewer("abc", "abc")).toBe(false);
    expect(isNewer("dev", "def")).toBe(false);
    expect(isNewer("abc", null)).toBe(false);
  });
  it("reloads only when idle, nothing open, nobody typing", () => {
    expect(safeToReload(UPDATE.idleMs, false, false)).toBe(true);
    expect(safeToReload(UPDATE.idleMs - 1, false, false)).toBe(false);
    expect(safeToReload(UPDATE.idleMs, true, false)).toBe(false);
    expect(safeToReload(UPDATE.idleMs, false, true)).toBe(false);
  });
});
