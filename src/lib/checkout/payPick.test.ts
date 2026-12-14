import { describe, expect, it } from "vitest";
import { usualPay } from "./payPick";

describe("usual pay method", () => {
  it("needs 3 picks", () => {
    expect(usualPay({ cash: 2 }, ["reader", "cash"])).toBeNull();
    expect(usualPay({ cash: 3, reader: 1 }, ["reader", "cash"])).toBe("cash");
  });
  it("no hint on a tie", () => expect(usualPay({ cash: 4, reader: 4 }, ["reader", "cash"])).toBeNull());
  it("only ways on screen count", () => expect(usualPay({ tap: 9, cash: 3 }, ["reader", "cash"])).toBe("cash"));
});
