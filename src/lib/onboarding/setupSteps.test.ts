import { describe, expect, it } from "vitest";
import { SETUP_DONE, STEPS, setupLabel, setupStepToSave } from "./data";

describe("3-step setup", () => {
  it("has 3 steps: salon, menu, team", () => expect([...STEPS]).toEqual(["salon", "menu", "team"]));
  it("saves 0–2 while setting up and 9 (= finished in the database) after the last step", () => {
    expect([0, 1, 2].map(setupStepToSave)).toEqual([0, 1, 2]);
    expect(setupStepToSave(3)).toBe(SETUP_DONE);
    expect(setupStepToSave(-1)).toBe(0);
  });
  it("labels old 10-step salons without going past 3", () => {
    expect(setupLabel(0)).toBe("Step 1 of 3");
    expect(setupLabel(6)).toBe("Step 3 of 3");
    expect(setupLabel(9)).toBe("Done");
  });
});
