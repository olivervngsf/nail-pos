import { describe, expect, it } from "vitest";
import { lapChanges } from "./liveLap";

const ON = { chair: "blue", fin: "orange" } as const;

describe("lapChanges", () => {
  it("never laps on the first look (page load, refresh)", () => {
    const seen = new Map<string, string>();
    expect(lapChanges(seen, [["a", "chair"], ["b", "fin"]], ON).size).toBe(0);
  });
  it("laps blue when a card moves into the chair, orange when the tech finishes", () => {
    const seen = new Map<string, string>([["a", "here"], ["b", "chair"]]);
    const out = lapChanges(seen, [["a", "chair"], ["b", "fin"]], ON);
    expect(out.get("a")).toBe("blue");
    expect(out.get("b")).toBe("orange");
  });
  it("same state again or a move into a quiet state = no lap", () => {
    const seen = new Map<string, string>([["a", "chair"], ["b", "chair"]]);
    const out = lapChanges(seen, [["a", "chair"], ["b", "paid"]], ON);
    expect(out.size).toBe(0);
    expect(seen.get("b")).toBe("paid");
  });
});
