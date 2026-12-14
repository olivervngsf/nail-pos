import { describe, expect, it } from "vitest";
import { seenOf, techNews } from "./techNews";
import type { Appt } from "./appts";

const now = new Date("2026-12-14T22:00:00Z").getTime();
const a = (id: string, start: string, status: Appt["status"] = "booked"): Appt => ({
  id, salonId: "s", start, end: new Date(new Date(start).getTime() + 3600_000).toISOString(), staffId: "k", services: [], status, source: "phone", note: "", updatedAt: "", synced: true,
} as unknown as Appt);

describe("tech phone news", () => {
  it("first look tells nothing", () => {
    expect(techNews(null, [a("1", "2026-12-14T23:00:00Z")], now)).toEqual([]);
  });
  it("new, moved and cancelled bookings", () => {
    const before = [a("1", "2026-12-14T23:00:00Z"), a("2", "2026-12-14T23:30:00Z")];
    const seen = seenOf(before);
    const after = [a("1", "2026-12-15T00:00:00Z"), a("2", "2026-12-14T23:30:00Z", "canceled"), a("3", "2026-12-14T23:45:00Z")];
    expect(techNews(seen, after, now).map((n) => `${n.kind}:${n.appt.id}`)).toEqual(["moved:1", "cancelled:2", "new:3"]);
    expect(techNews(seenOf(after), after, now)).toEqual([]); // told once
  });
  it("skips past bookings and ones this phone made", () => {
    const seen = seenOf([]);
    expect(techNews(seen, [a("p", "2026-12-14T19:00:00Z"), a("m", "2026-12-14T23:00:00Z")], now, new Set(["m"]))).toEqual([]);
  });
});
