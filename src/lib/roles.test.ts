import { describe, expect, it } from "vitest";
import { applyLevel, can, canOk, diffFromDefaults, levelOf } from "./roles";

describe("roles + permissions", () => {
  it("defaults = how the app worked before", () => {
    expect(can({}, "owner", "ok.refund")).toBe(true);
    expect(can({}, "manager", "ok.refund")).toBe(true);
    expect(can({}, "manager", "set.money")).toBe(true);
    expect(can({}, "front_desk", "ok.discount")).toBe(false);
    expect(can({}, "tech", "ok.discount")).toBe(false);
  });
  it("owner changes win, owner can't be limited", () => {
    const p = { manager: { "ok.refund": false, "set.money": false }, front_desk: { "ok.discount": true } };
    expect(canOk(p, "manager", "refund")).toBe(false);
    expect(can(p, "manager", "set.money")).toBe(false);
    expect(canOk(p, "front_desk", "discount")).toBe(true);
    expect(canOk(p, "owner", "refund")).toBe(true);
  });
  it("front desk never opens Settings, techs never OK", () => {
    expect(can({ front_desk: { "set.team": true } }, "front_desk", "set.team")).toBe(false);
    expect(can({ front_desk: { "ok.close": true } }, "tech", "ok.close")).toBe(false);
  });
  it("levels: defaults match, one tap fills a column, a change = custom", () => {
    expect(levelOf({}, "manager")).toBe("standard");
    expect(levelOf({}, "front_desk")).toBe("careful");
    const p = applyLevel({}, "front_desk", "standard");
    expect(canOk(p, "front_desk", "discount")).toBe(true);
    expect(canOk(p, "front_desk", "refund")).toBe(false);
    expect(levelOf(p, "front_desk")).toBe("standard");
    expect(levelOf({ ...p, front_desk: { ...p.front_desk, "ok.close": true } }, "front_desk")).toBeNull();
    const m = applyLevel({}, "manager", "careful");
    expect(can(m, "manager", "set.money")).toBe(false);
    expect(diffFromDefaults(applyLevel(m, "manager", "standard"))).toEqual({});
  });
  it("keeps only changes from the defaults", () => {
    expect(diffFromDefaults({ manager: { "ok.refund": true, "ok.close": false }, front_desk: { "ok.menu": false, "set.team": true } }))
      .toEqual({ manager: { "ok.close": false } });
  });
});

describe("tech booking powers", () => {
  it("are on by default, the owner can turn each off, the desk is never limited", () => {
    expect(can({}, "tech", "tech.book")).toBe(true);
    expect(can({}, "tech", "tech.cancel")).toBe(true);
    const p = { tech: { "tech.cancel": false, "tech.edit": true } } as const;
    expect(can(p, "tech", "tech.cancel")).toBe(false);
    expect(can(p, "tech", "tech.edit")).toBe(true);
    expect(can(p, "front_desk", "tech.cancel")).toBe(true);
    expect(can(p, "owner", "tech.cancel")).toBe(true);
    expect(can(p, "tech", "ok.discount")).toBe(false);
    expect(diffFromDefaults(p)).toEqual({ tech: { "tech.cancel": false } });
  });
  it("each tech can have their own switches; theirs win over the all-techs column", () => {
    const p = { tech: { "tech.cancel": false }, techs: { kim: { "tech.cancel": true, "tech.book": false }, linh: { "tech.cancel": false } } };
    expect(can(p, "tech", "tech.cancel", "kim")).toBe(true);
    expect(can(p, "tech", "tech.book", "kim")).toBe(false);
    expect(can(p, "tech", "tech.cancel", "linh")).toBe(false);
    expect(can(p, "tech", "tech.book", "linh")).toBe(true);
    expect(can(p, "tech", "tech.cancel")).toBe(false); // no id = the column
    expect(can(p, "front_desk", "tech.book", "kim")).toBe(true);
    // Linh's switch equals the column → dropped; Kim keeps only what differs.
    expect(diffFromDefaults(p)).toEqual({ tech: { "tech.cancel": false }, techs: { kim: { "tech.cancel": true, "tech.book": false } } });
  });
});
