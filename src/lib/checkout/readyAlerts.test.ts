import { describe, expect, it } from "vitest";
import { unseenReady, type ReadyRow } from "./readyAlerts";

const r = (id: string, at: string): ReadyRow => ({ id, number: 1, client: "Trang", cents: 8500, at, by: "Kim", apptId: null });

describe("ready to pay alerts", () => {
  it("shows finished tickets not seen on this device, oldest finish first", () => {
    const rows = [r("b", "2026-12-14T18:10:00Z"), r("a", "2026-12-14T18:00:00Z"), r("c", "2026-12-14T18:20:00Z")];
    expect(unseenReady(rows, { "c@2026-12-14T18:20:00Z": "x" }).map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("a ticket finished again after the desk reopened it shows again", () => {
    expect(unseenReady([r("a", "2026-12-14T18:30:00Z")], { "a@2026-12-14T18:00:00Z": "x" }).map((x) => x.id)).toEqual(["a"]);
  });
});
