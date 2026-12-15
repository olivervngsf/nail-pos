import { describe, expect, it } from "vitest";
import { dueAt, gapOf, isDue, lateDays, rebookHref, rebookPlan, splitClients, type MyClient } from "./myClients";

const now = new Date(2026, 11, 14, 15, 0); // Mon Dec 14, 3 PM
const ago = (d: number, h = 14) => { const x = new Date(now); x.setDate(x.getDate() - d); x.setHours(h, 0, 0, 0); return x.toISOString(); };
const c = (p: Partial<MyClient>): MyClient => ({ id: "c", name: "Ana", phone: "••0101", visits: 2, lastAt: ago(10), nextAt: null, gapDays: 14, last: [], ...p });

describe("my clients", () => {
  it("gap: own rhythm with 2+ visits, 3 weeks otherwise, kept 1–12 weeks", () => {
    expect(gapOf({ gapDays: 14 })).toBe(14);
    expect(gapOf({ gapDays: null })).toBe(21);
    expect(gapOf({ gapDays: 2 })).toBe(7);
    expect(gapOf({ gapDays: 200 })).toBe(84);
  });
  it("due back within 7 days or late, never when already booked or never came", () => {
    expect(isDue(c({}), now)).toBe(true); // 10 days ago, every 14 → due in 4
    expect(isDue(c({ lastAt: ago(3) }), now)).toBe(false); // due in 11
    expect(isDue(c({ nextAt: new Date(2026, 11, 20).toISOString() }), now)).toBe(false);
    expect(isDue(c({ lastAt: null, visits: 0 }), now)).toBe(false);
    expect(dueAt(c({ lastAt: null }))).toBeNull();
    expect(lateDays(c({ lastAt: ago(20) }), now)).toBe(6);
    expect(lateDays(c({}), now)).toBe(0);
  });
  it("split: due first (longest overdue first), then the rest in list order", () => {
    const list = [c({ id: "a", lastAt: ago(1) }), c({ id: "b", lastAt: ago(10) }), c({ id: "d", lastAt: ago(30) })];
    const s = splitClients(list, now);
    expect(s.due.map((x) => x.id)).toEqual(["d", "b"]);
    expect(s.recent.map((x) => x.id)).toEqual(["a"]);
  });
  it("rebook: same weekday + time after the usual gap, never before tomorrow", () => {
    const last = new Date(2026, 10, 30, 14, 7); // Mon Nov 30, 2:07 PM
    expect(rebookPlan(last, 21, now)).toEqual({ day: "2026-12-21", minute: 840 }); // 2:07 → 2:00
    // a gap that already passed rolls forward week by week
    expect(rebookPlan(new Date(2026, 9, 1, 10, 0), 14, now).day).toBe("2026-12-17");
    // today's ticket, every 3 weeks
    expect(rebookPlan(new Date(2026, 11, 14, 13, 30), 21, now)).toEqual({ day: "2027-01-04", minute: 810 });
  });
  it("rebook link opens Book with client, services, day and time", () => {
    const href = rebookHref({ id: "c1", name: "Ana Vo" }, [{ serviceId: "s1", name: "Gel", minutes: 45, cents: 4500 }, { name: "Custom", minutes: 10, cents: 500 }], { day: "2026-12-21", minute: 840 });
    expect(href).toBe("/t/book?client=c1&name=Ana+Vo&d=2026-12-21&m=840&svc=s1");
  });
});
