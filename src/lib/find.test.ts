import { describe, expect, it } from "vitest";
import { hiParts, initials2, isDeskPath, matchCmds, matchesThing } from "./find";

const label = (k: string) => ({ closeDay: "Close day", newTicket: "New ticket", payouts: "Open payout sheet", numbers: "Numbers" } as Record<string, string>)[k] ?? k;

describe("find anything", () => {
  it("only on desk screens", () => {
    expect(isDeskPath("/today")).toBe(true);
    expect(isDeskPath("/clients/c1")).toBe(true);
    expect(isDeskPath("/t")).toBe(false);
    expect(isDeskPath("/admin")).toBe(false);
    expect(isDeskPath("/todayx")).toBe(false);
  });
  it("matches commands by word starts, by role", () => {
    expect(matchCmds("close day", "owner", label).map((c) => c.key)).toEqual(["closeDay"]);
    expect(matchCmds("close day", "front_desk", label)).toEqual([]);
    expect(matchCmds("payout", "manager", label).map((c) => c.key)).toEqual(["payouts"]);
    expect(matchCmds("numbers", "manager", label)).toEqual([]);
    expect(matchCmds("", "front_desk", label)).toHaveLength(5);
  });
  it("highlights the typed part, accents ignored", () => {
    expect(hiParts("Linh Tran", "lin")).toEqual([["Lin", true], ["h Tran", false]]);
    expect(hiParts("Ngọc", "ngoc")).toEqual([["Ngọc", true]]);
    expect(hiParts("Mai", "x")).toEqual([["Mai", false]]);
  });
  it("finds tickets by number or name", () => {
    expect(matchesThing("#1284", "Linh", 1284)).toBe(true);
    expect(matchesThing("1284", "Linh", 1285)).toBe(false);
    expect(matchesThing("tran", "Linh Tran")).toBe(true);
    expect(matchesThing("ran", "Linh Tran")).toBe(false);
    expect(initials2("Linh Tran")).toBe("LT");
  });
});
