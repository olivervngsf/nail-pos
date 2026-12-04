import { describe, expect, it } from "vitest";
import { receiptLines } from "./escpos";
import { clientReceipt, type ReceiptInput } from "./receipt";

const W = { receipt: "Receipt", client: "Client", tech: "Nail tech", tip: "Tip", services: "Services", total: "Total" };
const ALL = { staff: true, tips: true, client: true };
const two: ReceiptInput = {
  salon: "Lotus Demo Nails", number: "#1287", when: "Nov 30, 2026, 9:19 PM", client: "Jennifer Morales",
  lines: [{ name: "Organic spa pedicure", cents: 8500, staffId: "l", staffName: "Linh" }, { name: "Regular spa pedicure", cents: 3800, staffId: "k", staffName: "Kim" }],
  tips: { l: 1275, k: 570 }, total: 14145, pay: [["VISA 9969", "$141.45"]], footer: ["Thank you!"],
};
const text = (i: ReceiptInput, o = ALL) => receiptLines(clientReceipt(i, W, o), 58).flatMap((l) => ("text" in l ? [l.text.trimEnd()] : []));

describe("client receipt", () => {
  it("prints client + nail tech on top, one line per service, tips, total (58 mm)", () => {
    const t = text(two);
    expect(t).toContain("Client: Jennifer Morales");
    expect(t).toContain("Nail tech: Linh, Kim");
    expect(t).toContain("Organic spa pedicure      $85.00");
    expect(t).toContain("  Linh");
    expect(t).toContain("Services                 $123.00");
    expect(t).toContain("Tip - Linh                $12.75");
    expect(t).toContain("Tip - Kim                  $5.70");
    expect(t).toContain("Total                    $141.45");
    expect(t.every((l) => l.length <= 32)).toBe(true);
  });

  it("one tech: no name under each service", () => {
    const t = text({ ...two, lines: two.lines.map((l) => ({ ...l, staffId: "k", staffName: "Kim" })), tips: { k: 1845 } });
    expect(t).toContain("Nail tech: Kim");
    expect(t).not.toContain("  Kim");
    expect(t).toContain("Tip - Kim                 $18.45");
  });

  it("follows the printer settings: no names, no tips", () => {
    const t = text(two, { staff: false, tips: false, client: false });
    expect(t.some((l) => l.startsWith("Client") || l.startsWith("Nail tech") || l.startsWith("Tip"))).toBe(false);
    expect(t).not.toContain("  Linh");
  });
});
