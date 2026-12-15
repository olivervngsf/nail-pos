import { describe, expect, it } from "vitest";
import { bookPowers } from "./bookPowers";

describe("booking powers per role (one panel for everyone)", () => {
  it("desk roles get the whole panel; only the owner sees full phones", () => {
    for (const r of ["owner", "manager", "front_desk"] as const) {
      const p = bookPowers(r, null);
      expect(p).toMatchObject({ allTechs: true, book: true, pickTech: true, clients: "salon", custom: true, source: true, repeat: true, note: true, move: "any", cancel: "any" });
      expect(p.fullPhone).toBe(r === "owner");
    }
  });
  it("a tech books only for themselves, only their clients, custom + note yes, repeat + source no, and the Roles switches apply", () => {
    const p = bookPowers("tech", null, "kim");
    expect(p).toMatchObject({ allTechs: false, book: true, pickTech: false, clients: "mine", fullPhone: false, custom: true, source: false, repeat: false, note: true, move: "own", cancel: "own", editLocked: false });
    const off = bookPowers("tech", { tech: { "tech.book": false, "tech.edit": false, "tech.cancel": false } } as never, "kim");
    expect(off).toMatchObject({ book: false, move: "none", cancel: "none" });
    const kimOnly = bookPowers("tech", { techs: { kim: { "tech.edit": false } } } as never, "kim");
    expect(kimOnly.move).toBe("none");
    expect(bookPowers("tech", { techs: { kim: { "tech.edit": false } } } as never, "vy").move).toBe("own");
  });
});
