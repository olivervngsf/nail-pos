import { describe, expect, it } from "vitest";
import { bySourceKind, sourceKind, sourceTag } from "./sourceTag";

describe("sourceTag", () => {
  it("three tags: online, phone, walk-in (desk counts as walk-in)", () => {
    for (const s of ["web", "google", "website", "instagram", "qr", "text"]) expect(sourceTag(s)).toBe("web");
    expect(sourceTag("phone")).toBe("phone");
    for (const s of ["walk_in", "kiosk", "desk", "staff", "staff_phone"]) expect(sourceTag(s)).toBe("walk");
  });
  it("only Online, Phone, Walk-in kinds (Oliver, Dec 14)", () => {
    expect(sourceKind("text")).toBe("online");
    expect(sourceKind("desk")).toBe("walk_in");
    expect(sourceKind("phone")).toBe("phone");
  });
  it("sums any source into the 3 kinds, in order, drops empty", () => {
    expect(bySourceKind([{ source: "desk", n: 2 }, { source: "google", n: 3 }, { source: "text", n: 1 }, { source: "kiosk", n: 1 }]))
      .toEqual([{ kind: "online", n: 4 }, { kind: "walk_in", n: 3 }]);
  });
});
