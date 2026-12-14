// One rule: once a booking has a ticket, the ticket is the truth (Dec 14, Oliver: booking said 1 service $85,
// the paid ticket had 3 services $208 because the tech added 2 on their phone and nothing copied them back).
// The server does the same in appt_list / my_appts (`_appt_services`); this covers the desk device's own ticket copy,
// which can be newer than the server (offline, edits waiting 600 ms).
import type { ApptService } from "./appts";

type Line = { serviceId?: string; name: string; minutes: number; cents: number };

/** The services to show for a booking: its ticket's service lines when there is a ticket with lines, else the booked ones. */
export function servicesWithTicket(booked: ApptService[], ticketLines?: Line[] | null): ApptService[] {
  if (!ticketLines || ticketLines.length === 0) return booked;
  return ticketLines.map((l) => ({ ...(l.serviceId ? { serviceId: l.serviceId } : {}), name: l.name, minutes: l.minutes, cents: l.cents }));
}

/** True when the two lists differ (names, prices or count), so callers only copy when needed. */
export function sameServices(a: ApptService[], b: ApptService[]): boolean {
  return a.length === b.length && a.every((s, i) => s.name === b[i].name && s.cents === b[i].cents && s.minutes === b[i].minutes);
}
