import { describe, expect, it } from "vitest";
import { ROLE_IN, ROLE_OUT, applyAdminPrefill, applyPrefill, payIn, payOut } from "./prefill";
import { NAIL_TEMPLATE, defaultHours, type Staff } from "./data";

const blank = { salonName: "", salonPhone: "", address: "", state: "CA", ownerName: "", ownerPhone: "", ownerEmail: "" };

describe("applyPrefill", () => {
  it("fills empty fields from the invite, phones shown the US way", () => {
    const { state, filled } = applyPrefill(blank, {
      name: "Lotus Nails", phone: "+14085550199", address: "1550 S Bascom Ave, Campbell, CA 95008", state: "NV",
      owner_name: "Lan Nguyen", owner_phone: "+14085550110", owner_email: "lan@example.com",
    });
    expect(state.salonName).toBe("Lotus Nails");
    expect(state.salonPhone).toBe("(408) 555-0199");
    expect(state.ownerPhone).toBe("(408) 555-0110");
    expect(state.state).toBe("NV");
    expect(filled).toEqual(["salonName", "salonPhone", "address", "ownerName", "ownerPhone", "ownerEmail", "state"]);
  });
  it("never overwrites what the owner typed", () => {
    const { state, filled } = applyPrefill({ ...blank, salonName: "My Name", state: "TX" }, { name: "Lotus Nails", state: "NV" });
    expect(state.salonName).toBe("My Name");
    expect(state.state).toBe("TX");
    expect(filled).toEqual([]);
  });
  it("skips empty facts and no facts", () => {
    expect(applyPrefill(blank, { name: " ", phone: null }).filled).toEqual([]);
    expect(applyPrefill(blank, null).filled).toEqual([]);
  });
});

describe("applyAdminPrefill (part 5: Founder Admin filled hours, menu + team)", () => {
  const base = { hours: defaultHours(), menu: NAIL_TEMPLATE, svcStage: "choose" as const, staff: [{ id: "me", name: "Lan", phone: "(408) 555-0110", role: "Owner", status: "You" }] as Staff[] };
  const facts = {
    hours: Array.from({ length: 7 }, (_, i) => ({ on: i < 6, open: i < 6 ? "09:30" : null, close: i < 6 ? "19:30" : null })),
    services: [{ id: "s1", cat: "Pedicures", name: "Spa pedicure", minutes: 45, priceCents: 4000 }],
    staff: [{ id: "k1", name: "Kim Le", phone: "+14085550981", role: "tech" as const, payType: "hourly" as const },
      { id: "x", name: "Lan again", phone: "+14085550110", role: "manager" as const }],
  };
  it("fills hours, the menu (ready to check) and new people with an invite code", () => {
    const { state, filled } = applyAdminPrefill(base, facts);
    expect(filled).toEqual(["hours", "menu", "team"]);
    expect(state.hours[0]).toEqual({ day: "Mon", on: true, open: "09:30", close: "19:30" });
    expect(state.hours[6]).toMatchObject({ day: "Sun", on: false, open: "10:00" });
    expect(state.svcStage).toBe("review");
    expect(state.menu).toEqual([{ id: "s1", cat: "Pedicures", name: "Spa pedicure", minutes: 45, priceCents: 4000, priceFrom: false, on: true }]);
    const kim = state.staff.find((m) => m.id === "k1")!;
    expect(kim).toMatchObject({ name: "Kim Le", phone: "(408) 555-0981", role: "Tech", pay: "Hourly $16", status: "Invited" });
    expect(kim.inviteCode).toMatch(/^[A-Z2-9]{10}$/);
    expect(state.staff).toHaveLength(2); // the owner's own phone isn't added twice
  });
  it("keeps a menu the owner already checked and does nothing with no facts", () => {
    const { state, filled } = applyAdminPrefill({ ...base, svcStage: "review" as const }, facts);
    expect(state.menu).toBe(NAIL_TEMPLATE);
    expect(filled).not.toContain("menu");
    expect(applyAdminPrefill(base, null).filled).toEqual([]);
    expect(applyAdminPrefill(base, { services: [], staff: [] }).filled).toEqual([]);
  });
  it("maps roles + pay both ways", () => {
    expect(payOut(payIn("booth_rent"))).toEqual({ payType: "booth_rent" });
    expect(payOut("Commission 60%")).toEqual({ payType: "commission", commissionPct: 60 });
    expect(ROLE_OUT[ROLE_IN.front_desk]).toBe("front_desk");
  });
});
