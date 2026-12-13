// The client's paper receipt, one layout for checkout and the Settings → Printer preview (Oliver, Dec 1):
// Client + Nail tech on top, each service on ONE line with its price on the right (tech under it when 2+ techs),
// then Services subtotal + one line per tip, then Total + how it was paid. Pure + tested.
import { formatCents } from "@/lib/money";
import type { ReceiptDoc } from "./escpos";

const $ = formatCents;

export type ReceiptWords = { receipt: string; client: string; tech: string; tip: string; services: string; total: string };
export type ReceiptOpts = { staff: boolean; tips: boolean; client: boolean };
export type ReceiptInput = {
  salon: string;
  number: string;              // "#1287"
  when: string;                // "Nov 30, 2026, 9:19 PM"
  client?: string;
  lines: { name: string; cents: number; staffId?: string; staffName?: string }[];
  /** Tip per staff id (cents). */
  tips: Record<string, number>;
  discount?: [string, number]; // label, cents off
  total: number;               // what the client paid in all
  pay: [string, string][];     // "VISA 9969  $141.45" / "Cash  $150.00" + "Change  $8.55"
  after?: string;              // e.g. "Refunded $141.45"
  footer: string[];
  qr?: string;
};

export function clientReceipt(r: ReceiptInput, w: ReceiptWords, o: ReceiptOpts): ReceiptDoc {
  const techs = [...new Set(r.lines.map((l) => l.staffName?.trim()).filter((n): n is string => !!n))];
  const nameOf = (id: string) => r.lines.find((l) => l.staffId === id)?.staffName?.trim() ?? "";
  const rows: ReceiptDoc["rows"] = [];

  const who: [string, string][] = [];
  if (o.client && r.client?.trim()) who.push([`${w.client}: ${r.client.trim()}`, ""]);
  if (o.staff && techs.length) who.push([`${w.tech}: ${techs.join(", ")}`, ""]);
  if (who.length) rows.push(...who, "sep");

  const underName = o.staff && techs.length > 1;
  for (const l of r.lines) {
    rows.push([l.name, $(l.cents)]);
    if (underName && l.staffName?.trim()) rows.push([`  ${l.staffName.trim()}`, ""]);
  }
  if (r.discount && r.discount[1] > 0) rows.push([r.discount[0], `-${$(r.discount[1])}`]);

  const tips = o.tips ? Object.entries(r.tips).filter(([, c]) => c > 0) : [];
  if (tips.length) {
    const services = r.lines.reduce((s, l) => s + l.cents, 0) - (r.discount?.[1] ?? 0);
    rows.push("sep", [w.services, $(services)]);
    for (const [id, c] of tips) {
      const n = o.staff ? nameOf(id) : "";
      rows.push([n ? `${w.tip} - ${n}` : w.tip, $(c)]);
    }
  }
  rows.push("sep", { bold: [w.total, $(r.total)] }, ...r.pay);
  if (r.after) rows.push({ text: r.after });

  return { title: r.salon, sub: [`${w.receipt} ${r.number}`, r.when], rows, footer: r.footer, qr: r.qr };
}
