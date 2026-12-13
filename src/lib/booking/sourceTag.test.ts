import { describe, expect, it } from "vitest";
import { sourceTag } from "./sourceTag";

describe("sourceTag", () => {
  it("three tags: web, phone, walk-in (desk counts as walk-in)", () => {
    for (const s of ["web", "google", "website", "instagram", "qr", "text"]) expect(sourceTag(s)).toBe("web");
    expect(sourceTag("phone")).toBe("phone");
    for (const s of ["walk_in", "kiosk", "desk", "staff", "staff_phone"]) expect(sourceTag(s)).toBe("walk");
  });
});
