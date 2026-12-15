import { describe, expect, it } from "vitest";
import { applyPrefill } from "./prefill";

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
