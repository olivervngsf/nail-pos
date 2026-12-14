import { describe, expect, it } from "vitest";
import { todayClients } from "./clientChips";
import type { Appt } from "@/lib/booking/appts";

const mk = (id: string, start: string, status: Appt["status"], name: string, phone = "", extra: Partial<Appt> = {}): Appt => ({
  id, salonId: "s", start, end: start, services: [], status, source: "desk", note: "", updatedAt: "", client: { name, phone }, ...extra,
});

describe("todayClients", () => {
  const now = new Date("2026-12-14T11:00:00");
  it("puts checked-in first, then closest to now; skips paid, ticketed, canceled, breaks", () => {
    const r = todayClients([
      mk("a", "2026-12-14T09:00:00", "booked", "Far"),
      mk("b", "2026-12-14T11:15:00", "confirmed", "Near"),
      mk("c", "2026-12-14T13:00:00", "arrived", "Here"),
      mk("d", "2026-12-14T11:00:00", "done", "Paid"),
      mk("e", "2026-12-14T11:00:00", "booked", "Ticketed", "", { ticketId: "t1" }),
      mk("f", "2026-12-14T11:00:00", "canceled", "Gone"),
      mk("g", "2026-12-14T11:00:00", "blocked", ""),
    ], now);
    expect(r.map((x) => x.name)).toEqual(["Here", "Near", "Far"]);
    expect(r[0].here).toBe(true);
  });
  it("one chip per person, max 5", () => {
    const list = Array.from({ length: 8 }, (_, i) => mk(String(i), `2026-12-14T1${i}:00:00`, "booked", `P${i}`, `+1408555000${i}`));
    list.push(mk("dup", "2026-12-14T10:30:00", "booked", "P0 again", "+14085550000"));
    const r = todayClients(list, now);
    expect(r).toHaveLength(5);
    expect(r.filter((x) => x.phone === "+14085550000")).toHaveLength(1);
  });
});
