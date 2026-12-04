import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DUR, EASE } from "./motionTokens";

const css = readFileSync("design/kit/kit.css", "utf8");
const ms = (name: string) => Number(css.match(new RegExp(`--${name}:(\\d+)ms`))![1]) / 1000;
const curve = (name: string) => css.match(new RegExp(`--${name}:cubic-bezier\\(([^)]+)\\)`))![1].split(",").map(Number);

describe("Motion library tokens = kit.css", () => {
  it("speeds match", () => {
    expect(DUR).toEqual({ fast: ms("t-fast"), mid: ms("t-mid"), slow: ms("t-slow"), out: ms("t-out"), outSlow: ms("t-out-slow") });
  });
  it("curves match", () => {
    expect([...EASE.enter]).toEqual(curve("ease"));
    expect([...EASE.exit]).toEqual(curve("ease-exit"));
  });
});
