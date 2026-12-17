import { describe, expect, it } from "vitest";
import { sampleOverview } from "./health";
import { adminFind } from "./find";

const o = sampleOverview();

describe("adminFind", () => {
  it("lists salons A–Z when empty", () => {
    const r = adminFind("", o.salons);
    expect(r.every((h) => h.kind === "salon")).toBe(true);
    const names = r.map((h) => h.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });
  it("finds a salon by the start of its name, ignoring case and accents", () => {
    const s = o.salons[0];
    const r = adminFind(s.salon_name.slice(0, 3).toUpperCase(), o.salons);
    expect(r[0]).toMatchObject({ kind: "salon", id: s.salon_id });
  });
  it("finds by owner phone last 4", () => {
    const s = o.salons.find((x) => x.owner_phone)!;
    const r = adminFind(s.owner_phone!.replace(/\D/g, "").slice(-4), o.salons);
    expect(r.some((h) => h.kind === "salon" && h.id === s.salon_id)).toBe(true);
    expect(r.some((h) => h.kind === "page")).toBe(false);
  });
  it("offers pages too", () => {
    expect(adminFind("wait", o.salons).some((h) => h.kind === "page" && h.href === "/admin/waitlist")).toBe(true);
    expect(adminFind("zzzz-nothing", o.salons)).toEqual([]);
  });
});
