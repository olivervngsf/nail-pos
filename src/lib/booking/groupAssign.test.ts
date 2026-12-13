import { describe, expect, it } from "vitest";
import { assign } from "./page";

// Same rule as the database's _group_pick (supabase/tests/group_slots.sql).
describe("group: one different tech per guest", () => {
  it("one free tech never fits two guests", () => {
    expect(assign([["kim"], ["kim"]], [{ minutes: 45 }, { minutes: 45 }])).toBeNull();
  });
  it("keeps the tech a guest asked for, even when Me (anyone) comes first", () => {
    expect(assign([["kim", "lan"], ["kim"]], [{ minutes: 45 }, { staffId: "kim", minutes: 45 }])).toEqual(["lan", "kim"]);
  });
  it("longest anyone visit picks first", () => {
    expect(assign([["kim", "lan"], ["lan"]], [{ minutes: 45 }, { minutes: 90 }])).toEqual(["kim", "lan"]);
  });
});
