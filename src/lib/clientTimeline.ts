// One client timeline (design "Twenty CRM ideas" frames B + B2, Dec 3): everything that happened with a client in one
// list, newest first, grouped Today · Coming up · Last week · then by month. Built from the client profile (paid visits,
// notes, care note, gift cards, photos, client since) + the bookings this device holds. Pure + tested.
import type { Appt } from "@/lib/booking/appts";
import type { Profile, Visit } from "@/lib/clients";

export type TLKind = "paid" | "refund" | "booked" | "here" | "noshow" | "canceled" | "note" | "care" | "gift" | "photo" | "joined";
/** Filter groups shown as "All kinds ▾": money, bookings, notes, gift + points, photos. */
export const TL_GROUPS = { money: ["paid", "refund"], bookings: ["booked", "here", "noshow", "canceled"], notes: ["note", "care"], gift: ["gift"], photos: ["photo"] } as const;
export type TLGroup = keyof typeof TL_GROUPS | "all";

export type TLEvent = {
  id: string; kind: TLKind; at: string;
  visit?: Visit; appt?: Appt;
  body?: string; by?: string | null;
  gift?: { last4: string; balanceCents: number };
};

const ten = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "").slice(-10);
/** A booking is this client's when it carries their id, or the same phone number. */
export const isClientAppt = (a: Appt, p: Pick<Profile, "id" | "phone">) =>
  (!!a.client?.id && a.client.id === p.id) || (!!ten(p.phone) && ten(a.client?.phone) === ten(p.phone));

export function buildTimeline(p: Profile, appts: Appt[], now = Date.now()): TLEvent[] {
  const ev: TLEvent[] = [];
  for (const v of p.visits) ev.push({ id: `v-${v.ticket_id}`, kind: v.status === "refunded" ? "refund" : "paid", at: v.at, visit: v });
  const paidTickets = new Set(p.visits.map((v) => v.ticket_id));
  for (const a of appts) {
    if (a.status === "blocked" || !isClientAppt(a, p)) continue;
    const start = new Date(a.start).getTime();
    if (a.status === "no_show") ev.push({ id: `a-${a.id}`, kind: "noshow", at: a.start, appt: a });
    else if (a.status === "canceled" || a.status === "walked_out") ev.push({ id: `a-${a.id}`, kind: "canceled", at: a.start, appt: a });
    else if (start > now && !a.arrivedAt && (a.status === "booked" || a.status === "confirmed")) ev.push({ id: `a-${a.id}`, kind: "booked", at: a.start, appt: a });
    // Checked in / seated: shown unless only the paid ticket is left to tell (then the visit row says it all).
    else if ((a.arrivedAt || a.status === "arrived") && !(a.ticketId && paidTickets.has(a.ticketId) && !a.arrivedAt)) ev.push({ id: `a-${a.id}`, kind: "here", at: a.arrivedAt || a.start, appt: a });
  }
  for (const n of p.notes_log) ev.push({ id: `n-${n.id}`, kind: "note", at: n.at, body: n.body, by: n.by });
  if (p.care && p.care_at) ev.push({ id: "care", kind: "care", at: p.care_at, body: p.care, by: p.care_by ?? null });
  for (const g of p.gift_cards) if (g.sold_at) ev.push({ id: `g-${g.last4}-${g.sold_at}`, kind: "gift", at: g.sold_at, gift: { last4: g.last4, balanceCents: Number(g.balance_cents) } });
  for (const ph of p.photos) ev.push({ id: `p-${ph.id}`, kind: "photo", at: ph.at, by: ph.by });
  if (p.since) ev.push({ id: "joined", kind: "joined", at: p.since });
  return ev.sort((a, b) => b.at.localeCompare(a.at));
}

/** Local "YYYY-MM-DD" of an ISO time. */
export const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Kind filter + any day range (inclusive, "" = open end). */
export function filterTimeline(ev: TLEvent[], group: TLGroup, from = "", to = ""): TLEvent[] {
  const kinds = group === "all" ? null : new Set<TLKind>(TL_GROUPS[group]);
  return ev.filter((e) => (!kinds || kinds.has(e.kind)) && (!from || localDay(e.at) >= from) && (!to || localDay(e.at) <= to));
}

export type TLSection = { key: "coming" | "today" | "week" | "month"; month?: string; events: TLEvent[] };
/** Today first, then Coming up (soonest first), Last week (1–7 days ago), then one section per month ("YYYY-MM"). */
export function sections(ev: TLEvent[], now = Date.now()): TLSection[] {
  const today = localDay(new Date(now).toISOString());
  const weekAgo = localDay(new Date(now - 7 * 86400000).toISOString());
  const out: TLSection[] = [];
  const push = (key: TLSection["key"], e: TLEvent, month?: string) => {
    const last = out.find((s) => s.key === key && s.month === month);
    if (last) last.events.push(e); else out.push({ key, month, events: [e] });
  };
  const future = ev.filter((e) => localDay(e.at) > today).sort((a, b) => a.at.localeCompare(b.at));
  for (const e of ev.filter((x) => localDay(x.at) === today)) push("today", e);
  for (const e of future) push("coming", e);
  for (const e of ev.filter((x) => localDay(x.at) < today)) {
    const d = localDay(e.at);
    if (d >= weekAgo) push("week", e); else push("month", e, d.slice(0, 7));
  }
  return out;
}
