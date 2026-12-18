// Today checklist after the 3-step setup (onboarding part 3). One rule turns the salon's real facts
// (from `setup_checks`, or the setup screen's own state) into rows. Nothing is ticked by hand: a row is done
// when the thing really exists (a paired device, a paid card sale, a closed day).
import type { Tone } from "@/lib/admin/signals";

export type SetupFacts = {
  setupStep: number;
  services: number;
  invited: number;
  joined: number;
  stripeLinked: boolean;
  chargesEnabled: boolean;
  cardSales: number;
  devices: number;
  businessMissing: number;
  paidTickets: number;
  closedDays: number;
  /** A practice $1 cash ticket was done on any device (onboarding part 5). Never a real sale. */
  practiceDone?: boolean;
  /** Clients on file (imported from a spreadsheet or added at the desk). Optional row "Client list". */
  clients?: number;
};

export type CheckKey = "salon" | "team" | "clients" | "payments" | "reader" | "device" | "printer" | "business" | "ticket" | "close";
export type CheckRow = { key: CheckKey; done: boolean; tone: Tone; href: string; n?: number; of?: number; optional?: boolean };

export const CHECK_ORDER: CheckKey[] = ["salon", "team", "clients", "payments", "reader", "device", "printer", "business", "ticket", "close"];

const HREF: Record<CheckKey, string> = {
  salon: "/settings/salon",
  team: "/settings/team",
  clients: "/settings/import-clients",
  payments: "/settings/payments",
  reader: "/settings/reader",
  device: "/settings/devices",
  printer: "/settings/printer",
  business: "/settings/business",
  ticket: "/checkout?practice=1&from=%2Ftoday",
  close: "/close-day",
};

/** `printer` = a printer is saved on THIS device (printers live per device, not in the database). */
export function checklist(f: SetupFacts, printer: boolean): CheckRow[] {
  const row = (key: CheckKey, done: boolean, extra: Partial<CheckRow> = {}): CheckRow =>
    ({ key, done, tone: done ? "good" : "none", href: HREF[key], ...extra });
  const teamAll = f.invited > 0 && f.joined >= f.invited;
  return [
    row("salon", f.setupStep >= 9 && f.services > 0, { n: f.services }),
    row("team", teamAll, { n: f.joined, of: f.invited, tone: teamAll ? "good" : f.invited > 0 ? "watch" : "none" }),
    row("clients", (f.clients ?? 0) > 0, { n: f.clients ?? 0, optional: true }),
    row("payments", f.chargesEnabled, { tone: f.chargesEnabled ? "good" : f.stripeLinked ? "watch" : "none" }),
    row("reader", f.cardSales > 0),
    row("device", f.devices > 0, { n: f.devices }),
    row("printer", printer, { optional: true }),
    row("business", f.businessMissing === 0, { n: f.businessMissing }),
    row("ticket", f.paidTickets > 0 || !!f.practiceDone),
    row("close", f.closedDays > 0),
  ];
}

export const doneCount = (rows: CheckRow[]) => rows.filter((r) => r.done).length;
/** First row that is not done = the one next step we push (one main button, law: goal-gradient). */
export const nextStep = (rows: CheckRow[]) => rows.find((r) => !r.done && !r.optional) ?? rows.find((r) => !r.done) ?? null;
/** Hide the card once everything that matters is done (the optional printer never keeps it open). */
export const allDone = (rows: CheckRow[]) => rows.every((r) => r.done || r.optional);
/** "You're open" card (peak-end): setup finished but no ticket yet, real or practice. Goes away after the first one. */
export const showOpenCard = (f: SetupFacts) => f.setupStep >= 9 && f.paidTickets === 0 && !f.practiceDone;
/** Close day screen: this close is the salon's first one (cheer once). */
export const firstClose = (f: SetupFacts | null | undefined) => !!f && f.closedDays === 0;

/** Facts the setup screen already knows (nothing paid, no device yet) before the server answers. */
export const factsFromSetup = (services: number, invited: number): SetupFacts => ({
  setupStep: 9, services, invited, joined: 0, stripeLinked: false, chargesEnabled: false,
  cardSales: 0, devices: 0, businessMissing: 1, paidTickets: 0, closedDays: 0, clients: 0,
});

/** Sample salon for the test copy: 2 of 10 done (salon + payments; team 3 of 5 joined). */
export const SAMPLE_FACTS: SetupFacts = {
  setupStep: 9, services: 24, invited: 5, joined: 3, stripeLinked: true, chargesEnabled: true,
  cardSales: 0, devices: 0, businessMissing: 2, paidTickets: 0, closedDays: 0, clients: 0,
};
