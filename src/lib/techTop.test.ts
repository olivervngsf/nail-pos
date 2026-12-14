import { describe, expect, it } from "vitest";
import { bump, topIds } from "./techTop";

describe("tech top services", () => {
  it("ranks by count, then most recent, then menu order; skips removed services", () => {
    let c = {};
    c = bump(c, "gel", 1); c = bump(c, "gel", 2); c = bump(c, "art", 3);
    c = bump(c, "fill", 1); c = bump(c, "gone", 5); c = bump(c, "gone", 6); c = bump(c, "gone", 7);
    expect(topIds(c, ["fill", "gel", "art", "x"])).toEqual(["gel", "art", "fill"]);
  });
  it("keeps 5 at most", () => {
    let c = {};
    for (const id of ["a", "b", "c", "d", "e", "f"]) c = bump(c, id, 1);
    expect(topIds(c, ["a", "b", "c", "d", "e", "f"])).toEqual(["a", "b", "c", "d", "e"]);
  });
});
