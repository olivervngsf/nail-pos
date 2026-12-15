import { describe, expect, it } from "vitest";
import { backOf, keepFrom, safePath, withFrom } from "./flowBack";

const q = (s: string) => new URLSearchParams(s);

describe("flowBack (F3: Back goes where I came from)", () => {
  it("goes back to the calendar on the same day", () => {
    const href = withFrom("/checkout/abc?pay=1", "/calendar?view=day&d=2026-12-15");
    const b = backOf(q(href.split("?")[1]));
    expect(b).toEqual({ href: "/calendar?view=day&d=2026-12-15", place: "calendar" });
  });
  it("knows Today, Clients, Close day", () => {
    expect(backOf(q("from=" + encodeURIComponent("/today?view=board"))).place).toBe("today");
    expect(backOf(q("from=" + encodeURIComponent("/clients?c=1"))).place).toBe("clients");
    expect(backOf(q("from=/close-day")).place).toBe("closeDay");
  });
  it("defaults to Checkout on the desk, Home on the tech phone", () => {
    expect(backOf(q(""))).toEqual({ href: "/checkout", place: "checkout" });
    expect(backOf(q(""), "tech")).toEqual({ href: "/t", place: "home" });
  });
  it("never loops back to a ticket page", () => {
    expect(backOf(q("from=/checkout/xyz")).href).toBe("/checkout");
  });
  it("never leaves the site", () => {
    expect(safePath("//evil.com")).toBeNull();
    expect(safePath("https://evil.com")).toBeNull();
    expect(safePath("/\\evil.com")).toBeNull();
    expect(backOf(q("from=" + encodeURIComponent("//evil.com"))).href).toBe("/checkout");
    expect(backOf(q("from=/settings/x")).href).toBe("/checkout");
  });
  it("reads the tech phone short form", () => {
    expect(backOf(q("from=cal&d=2026-12-15"), "tech")).toEqual({ href: "/t/schedule?d=2026-12-15", place: "calendar" });
    expect(backOf(q("from=cal&d=2026-12-15"))).toEqual({ href: "/calendar?view=day&d=2026-12-15", place: "calendar" });
  });
  it("keeps the origin for the next ticket", () => {
    expect(keepFrom("/checkout/new", q("from=" + encodeURIComponent("/calendar?d=2026-12-15")))).toBe("/checkout/new?from=%2Fcalendar%3Fd%3D2026-12-15");
    expect(keepFrom("/checkout/new", q(""))).toBe("/checkout/new");
  });
});
