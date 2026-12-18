import { describe, expect, it } from "vitest";
import { allDone, checklist, doneCount, factsFromSetup, firstClose, nextStep, SAMPLE_FACTS, showOpenCard, type SetupFacts } from "./checklist";

const all: SetupFacts = { setupStep: 9, services: 10, invited: 2, joined: 2, stripeLinked: true, chargesEnabled: true,
  cardSales: 1, devices: 1, businessMissing: 0, paidTickets: 3, closedDays: 1, clients: 40 };

describe("setup checklist", () => {
  it("right after setup: only salon + menu done, payments is next", () => {
    const rows = checklist(factsFromSetup(12, 3), false);
    expect(rows).toHaveLength(10);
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
    expect(doneCount(rows)).toBe(9);
    expect(allDone(rows)).toBe(true);
    expect(nextStep(rows)?.key).toBe("printer");
  });
  it("client list is optional: done once any client is on file, never the next step", () => {
    const rows = checklist({ ...all, clients: 0 }, true);
    expect(rows.find((r) => r.key === "clients")).toMatchObject({ done: false, optional: true, href: "/settings/import-clients" });
    expect(allDone(rows)).toBe(true);
    expect(nextStep(checklist(factsFromSetup(12, 3), false))?.key).not.toBe("clients");
  });
  it("sample salon shows 2 of 10", () => {
    expect(doneCount(checklist(SAMPLE_FACTS, false))).toBe(2);
  });
  it("links go to real pages", () => {
    const rows = checklist(all, true);
    expect(rows.every((r) => r.href.startsWith("/"))).toBe(true);
    expect(rows.find((r) => r.key === "ticket")?.href).toBe("/checkout?practice=1&from=%2Ftoday");
  });
  it("a practice ticket ticks First ticket without any real sale", () => {
    const f = { ...factsFromSetup(12, 3), practiceDone: true };
    expect(checklist(f, false).find((r) => r.key === "ticket")?.done).toBe(true);
    expect(f.paidTickets).toBe(0);
  });
  it("You're open card: after setup, gone after the first ticket (real or practice)", () => {
    const f = factsFromSetup(12, 3);
    expect(showOpenCard(f)).toBe(true);
    expect(showOpenCard({ ...f, practiceDone: true })).toBe(false);
    expect(showOpenCard({ ...f, paidTickets: 1 })).toBe(false);
    expect(showOpenCard({ ...f, setupStep: 2 })).toBe(false);
  });
  it("first close day = no day closed yet", () => {
    expect(firstClose(factsFromSetup(1, 0))).toBe(true);
    expect(firstClose(all)).toBe(false);
    expect(firstClose(null)).toBe(false);
  });
});
