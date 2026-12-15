import { describe, expect, it } from "vitest";
import { allDone, checklist, doneCount, factsFromSetup, nextStep, SAMPLE_FACTS, type SetupFacts } from "./checklist";

const all: SetupFacts = { setupStep: 9, services: 10, invited: 2, joined: 2, stripeLinked: true, chargesEnabled: true,
  cardSales: 1, devices: 1, businessMissing: 0, paidTickets: 3, closedDays: 1 };

describe("setup checklist", () => {
  it("right after setup: only salon + menu done, payments is next", () => {
    const rows = checklist(factsFromSetup(12, 3), false);
    expect(rows).toHaveLength(9);
    expect(doneCount(rows)).toBe(1);
    expect(rows.find((r) => r.key === "team")?.tone).toBe("watch");
    expect(nextStep(rows)?.key).toBe("team");
    expect(allDone(rows)).toBe(false);
  });
  it("team is done only when everyone invited joined", () => {
    expect(checklist({ ...all, joined: 1 }, true).find((r) => r.key === "team")?.done).toBe(false);
    expect(checklist({ ...all, invited: 0, joined: 0 }, true).find((r) => r.key === "team")?.tone).toBe("none");
  });
  it("Stripe linked but not able to charge = watch, not done", () => {
    const p = checklist({ ...all, chargesEnabled: false }, true).find((r) => r.key === "payments");
    expect(p?.done).toBe(false);
    expect(p?.tone).toBe("watch");
  });
  it("printer is optional: it never keeps the card open", () => {
    const rows = checklist(all, false);
    expect(doneCount(rows)).toBe(8);
    expect(allDone(rows)).toBe(true);
    expect(nextStep(rows)?.key).toBe("printer");
  });
  it("sample salon shows 2 of 9", () => {
    expect(doneCount(checklist(SAMPLE_FACTS, false))).toBe(2);
  });
  it("links go to real pages", () => {
    const rows = checklist(all, true);
    expect(rows.every((r) => r.href.startsWith("/"))).toBe(true);
    expect(rows.find((r) => r.key === "ticket")?.href).toBe("/checkout?new=1");
  });
});
