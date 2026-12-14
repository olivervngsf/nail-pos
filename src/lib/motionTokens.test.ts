import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DUR, EASE, POP_FROM, PRESS, STAGGER } from "./motionTokens";

const kit = readFileSync("design/kit/kit.css", "utf8");
const ms = (name: string) => Number(kit.match(new RegExp(`--${name}:(\\d+)ms`))![1]) / 1000;
const num = (name: string) => Number(kit.match(new RegExp(`--${name}:([\\d.]+)`))![1]);
const curve = (name: string) => kit.match(new RegExp(`--${name}:cubic-bezier\\(([^)]+)\\)`))![1].split(",").map(Number);

describe("Motion library tokens = kit.css", () => {
  it("speeds match", () => {
    expect(DUR).toEqual({ fast: ms("t-fast"), mid: ms("t-mid"), slow: ms("t-slow"), out: ms("t-out"), outSlow: ms("t-out-slow"), pulse: ms("t-pulse"), count: ms("t-count") });
  });
  it("curves match", () => {
    expect([...EASE.enter]).toEqual(curve("ease"));
    expect([...EASE.exit]).toEqual(curve("ease-exit"));
    expect([...EASE.move]).toEqual(curve("ease-move"));
  });
  it("press, pop-up start and stagger match", () => {
    expect(PRESS).toBe(num("press"));
    expect(POP_FROM).toBe(num("pop-from"));
    expect(STAGGER).toBe(ms("stagger"));
  });
  it("rules hold: leaving is at least ~20% quicker, pop-ups 150–250ms, no bounce curves", () => {
    expect(DUR.out).toBeLessThanOrEqual(DUR.mid * 0.82);
    expect(DUR.outSlow).toBeLessThanOrEqual(DUR.slow * 0.8);
    expect(DUR.mid).toBeGreaterThanOrEqual(0.15);
    expect(DUR.mid).toBeLessThanOrEqual(0.25);
    for (const c of [EASE.enter, EASE.exit, EASE.move]) { expect(c[1]).toBeGreaterThanOrEqual(0); expect(c[1]).toBeLessThanOrEqual(1); expect(c[3]).toBeLessThanOrEqual(1); }
  });
});

describe("every list that settles in has its CSS", () => {
  it("globals.css uses the same list as motion.ts STAGGERS", async () => {
    const { STAGGERS } = await import("./motion");
    const g = readFileSync("src/app/globals.css", "utf8");
    expect(g).toContain(`:is(${STAGGERS}):not([data-settled]) > *`);
  });
});
