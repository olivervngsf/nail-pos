import { describe, it, expect } from "vitest";
import { mergeBell, pruneBell, unreadOf, BELL_MAX, type BellItem } from "./bell";

const now = Date.parse("2026-12-15T20:00:00Z");
const it_ = (id: string, minAgo: number): BellItem => ({ id, kind: "ready", title: id, at: new Date(now - minAgo * 60000).toISOString() });

describe("bell", () => {
  it("newest first, same id replaced", () => {
    const l = mergeBell([it_("a", 10), it_("b", 5)], it_("a", 1), now);
    expect(l.map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("drops items older than 2 days and keeps at most 30", () => {
    const many = Array.from({ length: 40 }, (_, i) => it_("x" + i, i));
    expect(pruneBell(many, now)).toHaveLength(BELL_MAX);
    expect(pruneBell([it_("old", 3 * 24 * 60)], now)).toHaveLength(0);
  });
  it("unread = after the bell was last opened", () => {
    const l = [it_("a", 1), it_("b", 30)];
    expect(unreadOf(l, null)).toBe(2);
    expect(unreadOf(l, new Date(now - 10 * 60000).toISOString())).toBe(1);
  });
});
