import { describe, expect, it } from "vitest";
import { buildTimeline, filterTimeline, isClientAppt, sections } from "./clientTimeline";
import type { Profile } from "@/lib/clients";
import type { Appt } from "@/lib/booking/appts";

const now = new Date("2026-12-03T12:00:00").getTime();
const at = (d: string, h = 10) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00`).toISOString();
const p = {
  id: "c1", name: "Linh Tran", phone: "+14085557011", since: at("2025-03-04"), care: "Likes short square", care_by: "Kim", care_at: at("2026-11-06"),
  visits: [
    { ticket_id: "t1", number: 1284, at: at("2026-12-03", 11), status: "paid", services: null, subtotal: 4400, discount: 0, tip: 800, total: 5200, payments: null },
    { ticket_id: "t0", number: 1219, at: at("2026-11-11"), status: "refunded", services: null, subtotal: 4100, discount: 0, tip: 700, total: 4800, payments: null },
  ],
  notes_log: [{ id: "n1", body: "Softer pink", ticket_id: null, by: "Kim", at: at("2026-11-28") }],
  gift_cards: [{ last4: "8841", balance_cents: 2500, sold_at: at("2026-10-30") }],
  photos: [], stats: { visits: 2, spent: 8500, avg: 4250, avg_tip: 750, gap_days: 21, last_visit: at("2026-12-03") },
} as unknown as Profile;
const ap = (id: string, start: string, extra: Partial<Appt> = {}): Appt => ({ id, salonId: "s", start, end: start, services: [], status: "booked", source: "web", note: "",
  client: { name: "Linh", phone: "(408) 555-7011" }, updatedAt: "", ...extra });

describe("client timeline", () => {
  const appts = [
    ap("next", at("2026-12-18", 11)),
    ap("today", at("2026-12-03", 10), { status: "arrived", arrivedAt: at("2026-12-03", 10), ticketId: "t1" }),
    ap("miss", at("2026-11-20"), { status: "no_show" }),
    ap("other", at("2026-12-10"), { client: { name: "Someone", phone: "+14085550000" } }),
    ap("break", at("2026-12-10"), { status: "blocked" }),
  ];
  const ev = buildTimeline(p, appts, now);

  it("joins visits, bookings, notes, care, gift cards and client since; only this client's bookings", () => {
    const kinds = ev.map((e) => e.kind).sort();
    expect(kinds).toEqual(["booked", "care", "gift", "here", "joined", "note", "noshow", "paid", "refund"].sort());
    expect(ev[0].kind).toBe("booked");                    // newest first (future on top before sectioning)
    expect(isClientAppt(appts[3], p)).toBe(false);
    expect(isClientAppt({ ...appts[3], client: { id: "c1", name: "", phone: "" } }, p)).toBe(true);
  });

  it("groups Today, Coming up, Last week, then months", () => {
    const s = sections(ev, now);
    expect(s.map((x) => x.key + (x.month ? `:${x.month}` : ""))).toEqual(["today", "coming", "week", "month:2026-11", "month:2026-10", "month:2025-03"]);
    expect(s[0].events.map((e) => e.kind)).toEqual(["paid", "here"]);
    expect(s[2].events.map((e) => e.kind)).toEqual(["note"]);   // Nov 28 = 5 days ago
  });

  it("filters by kind and any date range", () => {
    expect(filterTimeline(ev, "money").map((e) => e.kind)).toEqual(["paid", "refund"]);
    expect(filterTimeline(ev, "bookings").map((e) => e.kind)).toEqual(["booked", "here", "noshow"]);
    expect(filterTimeline(ev, "all", "2026-11-01", "2026-11-30").map((e) => e.kind)).toEqual(["note", "noshow", "refund", "care"]);
    expect(filterTimeline(ev, "all", "2026-12-04", "")).toHaveLength(1);
  });
});
