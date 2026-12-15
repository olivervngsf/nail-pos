import { describe, expect, it } from "vitest";
import { sameServices, servicesWithTicket } from "./apptTicket";

const booked = [{ serviceId: "s1", name: "Organic spa pedicure", minutes: 75, cents: 8500 }];
const lines = [
  { id: "a", serviceId: "s1", name: "Organic spa pedicure", minutes: 75, cents: 8500 },
  { id: "b", serviceId: "s2", name: "Regular spa pedicure", minutes: 45, cents: 3800, fromPhone: true },
];

describe("servicesWithTicket", () => {
  it("keeps the booked services when there is no ticket", () => {
    expect(servicesWithTicket(booked, undefined)).toBe(booked);
    expect(servicesWithTicket(booked, [])).toBe(booked);
  });
  it("shows the ticket's lines once a ticket exists (tech added one on the phone)", () => {
    const out = servicesWithTicket(booked, lines);
    expect(out.map((s) => s.name)).toEqual(["Organic spa pedicure", "Regular spa pedicure"]);
    expect(out.reduce((x, s) => x + s.cents, 0)).toBe(12300);
    expect(out[1]).toEqual({ serviceId: "s2", name: "Regular spa pedicure", minutes: 45, cents: 3800 });
  });
  it("tells when two lists are the same", () => {
    expect(sameServices(booked, servicesWithTicket(booked, [lines[0]]))).toBe(true);
    expect(sameServices(booked, servicesWithTicket(booked, lines))).toBe(false);
  });
});
