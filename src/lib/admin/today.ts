// Founder Admin · Salons (Dec 17, Oliver picked A + H + K on the review page "Founder Admin · Salons: audit + 10 variations").
// A + H = "Today": one to-do per salon (the most urgent thing), tick it off, ticked ones stay struck until tomorrow.
// K = a table with preset views (All / Needs you / Setting up / Pilot / Paying / Check-in due) + a side panel.
// Pure rules only, tested in today.test.ts.
import { isDemoSalon } from "@/lib/demoSalon";
import { setupLabel } from "@/lib/onboarding/data";
import {
  CHECKIN_EVERY_DAYS, PILOT_ENDS_SOON_DAYS, alertsFor, checkinDue, daysSinceCheckin, income, needDueIn, pilotDaysLeft, planOf,
  type Overview, type SalonFacts,
} from "./health";
import { COLUMNS, COLUMN_LABEL, healthRows, isOff, type HealthRow } from "./signals";

/* ---------- stage: where the salon is in its life with us ---------- */
export type Stage = "demo" | "invited" | "setup" | "pilot" | "paying" | "late" | "noplan";
export const STAGE_LABEL: Record<Stage, string> = {
  demo: "Demo", invited: "Invited", setup: "Setting up", pilot: "Pilot", paying: "Paying", late: "Payment late", noplan: "Live · no plan",
};
const SETUP_DONE = 9;
export function stageOf(s: SalonFacts): Stage {
  if (isDemoSalon(s.salon_id)) return "demo";
  if (!s.owner_joined) return "invited";
  if (s.setup_step < SETUP_DONE) return "setup";
  const p = planOf(s);
  return p === "paid" ? "paying" : p === "late" ? "late" : p === "pilot" ? "pilot" : "noplan";
}
/** The words under the stage: "Step 7 of 10" / "Day 12 of 30" / "Since Nov 2". Setting up is normal, never a problem. */
export function stageMeta(s: SalonFacts, nowIso: string): { label: string; sub: string } {
  const st = stageOf(s);
  if (st === "demo") return { label: STAGE_LABEL.demo, sub: "Sales demo · sample data" };
  if (st === "invited") return { label: STAGE_LABEL.invited, sub: s.invite_open ? "Owner hasn’t joined" : "Invite expired" };
  if (st === "setup") return { label: STAGE_LABEL.setup, sub: setupLabel(s.setup_step) };
  if (st === "pilot") { const left = pilotDaysLeft(s, nowIso); return { label: STAGE_LABEL.pilot, sub: left === null ? "" : `${left} day${left === 1 ? "" : "s"} left` }; }
  return { label: STAGE_LABEL[st], sub: "" };
}

/* ---------- Today: one to-do per salon ---------- */
export type Act = "call" | "text" | "checkin" | "need" | "newcode" | "open";
export type Todo = {
  salon_id: string; salon: string; kind: string; level: "bad" | "watch";
  title: string; why: string; verb: string; act: Act; tab?: string;
};
export type Done = { salon_id: string; salon: string; kind: string; title: string; at: string; by: string };

const first = (s: SalonFacts) => s.owner_name?.split(" ")[0] ?? "the owner";
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
/** Button per alert kind: a verb, never "OK". */
const ALERT_ACT: Record<string, { act: Act; verb: (f: string) => string; tab?: string }> = {
  stripe_payouts: { act: "call", verb: (f) => `Call ${f}`, tab: "stripe" },
  stripe_charges: { act: "call", verb: (f) => `Call ${f}`, tab: "stripe" },
  devices_offline: { act: "call", verb: (f) => `Call ${f}`, tab: "devices" },
  no_tickets: { act: "call", verb: (f) => `Call ${f}` },
  setup_stuck: { act: "call", verb: (f) => `Call ${f}`, tab: "setup" },
  texting_waiting: { act: "open", verb: () => "Open texting", tab: "texting" },
  plan_late: { act: "text", verb: (f) => `Text ${f}`, tab: "plan" },
  invite_expired: { act: "newcode", verb: () => "Make new code" },
  owner_not_joined: { act: "text", verb: (f) => `Text ${f}` },
};
/** Words for a ticked to-do (the alert itself may be gone by then). */
export const DONE_TITLE: Record<string, string> = {
  stripe_payouts: "Stripe payouts", stripe_charges: "Card payments off", devices_offline: "Salon device off", no_tickets: "No tickets",
  setup_stuck: "Setup stuck", texting_waiting: "Texting approval", plan_late: "Plan payment late", invite_expired: "Invite expired",
  owner_not_joined: "Owner not joined", need: "Next step", pilot_end: "Pilot ending", checkin: "Check-in",
};

/** Every to-do for one salon, most urgent first. Today shows the first one not ticked today. */
export function todosFor(s: SalonFacts, nowIso: string): Todo[] {
  if (isDemoSalon(s.salon_id)) return []; // the demo salon never needs us
  const base = { salon_id: s.salon_id, salon: s.salon_name };
  const f = first(s);
  const out: Todo[] = [];
  const alerts = alertsFor(s, nowIso);
  for (const a of alerts.filter((x) => x.level === "bad")) {
    const m = ALERT_ACT[a.kind] ?? { act: "open" as Act, verb: () => "Open salon" };
    out.push({ ...base, kind: a.kind, level: "bad", title: a.title, why: a.why, verb: m.verb(f), act: m.act, tab: m.tab });
  }
  const due = needDueIn(s, nowIso);
  if (s.need && due !== null && due <= 0) {
    out.push({ ...base, kind: "need", level: due < 0 ? "bad" : "watch", title: s.need,
      why: `${due < 0 ? `Overdue ${plural(-due, "day")}` : "Due today"}${s.need_who ? ` · ${s.need_who}` : ""}`, verb: "Mark done", act: "need" });
  }
  for (const a of alerts.filter((x) => x.level !== "bad")) {
    const m = ALERT_ACT[a.kind] ?? { act: "open" as Act, verb: () => "Open salon" };
    out.push({ ...base, kind: a.kind, level: "watch", title: a.title, why: a.why, verb: m.verb(f), act: m.act, tab: m.tab });
  }
  const left = pilotDaysLeft(s, nowIso);
  if (left !== null && left <= PILOT_ENDS_SOON_DAYS)
    out.push({ ...base, kind: "pilot_end", level: "watch", title: `Pilot ends in ${plural(left, "day")}`, why: `Ask ${f} to stay on a paid plan.`, verb: `Call ${f}`, act: "call", tab: "plan" });
  if (s.owner_joined && checkinDue(s, nowIso)) {
    const n = daysSinceCheckin(s, nowIso);
    out.push({ ...base, kind: "checkin", level: "watch", title: "Time for a check-in",
      why: s.checkin_at ? `Last talk ${n} days ago${s.checkin_by ? ` · ${s.checkin_by}` : ""}` : `No check-in in ${n} days since joining`, verb: "Log check-in", act: "checkin", tab: "checkins" });
  }
  return out;
}

const sameDay = (a: string, b: string, tz = "America/Los_Angeles") =>
  new Date(a).toLocaleDateString("en-CA", { timeZone: tz }) === new Date(b).toLocaleDateString("en-CA", { timeZone: tz });

/** Today's list: open to-dos (bad first, then by salon), and what was ticked today (stays struck until tomorrow). */
export function today(o: Overview): { open: Todo[]; done: Done[] } {
  const ticked = new Set(o.handled.map((h) => `${h.salon_id}:${h.kind}`));
  const open: Todo[] = [];
  for (const s of o.salons) {
    const t = todosFor(s, o.now).find((x) => !ticked.has(`${x.salon_id}:${x.kind}`));
    if (t) open.push(t);
  }
  open.sort((a, b) => (a.level === b.level ? a.salon.localeCompare(b.salon) : a.level === "bad" ? -1 : 1));
  const name = (id: string) => o.salons.find((s) => s.salon_id === id)?.salon_name ?? "Salon";
  const done: Done[] = o.handled
    .filter((h) => o.salons.some((s) => s.salon_id === h.salon_id))
    .map((h) => ({ salon_id: h.salon_id, salon: name(h.salon_id), kind: h.kind, title: DONE_TITLE[h.kind] ?? "Handled", at: h.at, by: h.by }));
  // A check-in logged today counts as done, even when nobody ticked it.
  for (const s of o.salons) {
    if (s.checkin_at && sameDay(s.checkin_at, o.now) && !done.some((d) => d.salon_id === s.salon_id && d.kind === "checkin"))
      done.push({ salon_id: s.salon_id, salon: s.salon_name, kind: "checkin", title: "Check-in", at: s.checkin_at, by: s.checkin_by ?? "" });
  }
  done.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return { open, done };
}

/** One summary line (H): "2 need you now, 3 to watch. 1 pilot ends this week. $49/mo from 1 paying salon." */
export function brief(o: Overview, t = today(o)): string {
  const bad = t.open.filter((x) => x.level === "bad").length, watch = t.open.length - bad;
  const parts: string[] = [];
  if (!t.open.length) parts.push("Nothing needs you today.");
  else parts.push(`${bad ? `${bad} need${bad === 1 ? "s" : ""} you now` : ""}${bad && watch ? ", " : ""}${watch ? `${watch} to look at` : ""}.`.replace(/^./, (c) => c.toUpperCase()));
  const ending = o.salons.filter((s) => { const l = pilotDaysLeft(s, o.now); return l !== null && l <= 7; }).length;
  if (ending) parts.push(`${plural(ending, "pilot")} end${ending === 1 ? "s" : ""} this week.`);
  const inc = income(o);
  parts.push(inc.paid ? `$${Math.round(inc.cents / 100)}/mo from ${plural(inc.paid, "paying salon")}.` : "No paying salons yet.");
  return parts.join(" ");
}

/* ---------- K: preset views + totals ---------- */
export const VIEWS = ["all", "needs", "setup", "pilot", "paying", "checkin"] as const;
export type View = (typeof VIEWS)[number];
export const VIEW_LABEL: Record<View, string> = {
  all: "All", needs: "Needs you", setup: "Setting up", pilot: "Pilot", paying: "Paying", checkin: "Check-in due",
};
/** Salons with an open to-do in Today: the only ones "Needs you" shows, with red ones. */
export function needIds(o: Overview): Set<string> {
  return new Set(today(o).open.map((t) => t.salon_id));
}
export function inView(v: View, r: HealthRow, nowIso: string, need?: Set<string>): boolean {
  const st = stageOf(r.s);
  switch (v) {
    case "all": return true;
    case "needs": return !isDemoSalon(r.s.salon_id) && (r.tone === "bad" || (need ? need.has(r.s.salon_id) : false));
    case "setup": return st === "invited" || st === "setup";
    case "pilot": return st === "pilot";
    case "paying": return st === "paying" || st === "late";
    case "checkin": return r.s.owner_joined && checkinDue(r.s, nowIso);
  }
}
export function viewRows(o: Overview, v: View): HealthRow[] {
  const need = needIds(o);
  return healthRows(o.salons, o.now).filter((r) => inView(v, r, o.now, need));
}
export function viewCounts(o: Overview): Record<View, number> {
  const rows = healthRows(o.salons, o.now), need = needIds(o);
  return Object.fromEntries(VIEWS.map((v) => [v, rows.filter((r) => inView(v, r, o.now, need)).length])) as Record<View, number>;
}
/** Totals row: salons · people · paying · $/mo. */
export function tableTotals(rows: HealthRow[]): { salons: number; people: number; paying: number; cents: number } {
  const o = { me: "", now: "", handled: [], salons: rows.map((r) => r.s) };
  const inc = income(o);
  return { salons: rows.length, people: rows.reduce((n, r) => n + (r.s.staff ?? 0), 0), paying: inc.paid, cents: inc.cents };
}
/** "3 days ago · Elang · Happy" for the Last check-in column. */
export function lastCheckin(s: SalonFacts, nowIso: string): { text: string; due: boolean } {
  if (!s.checkin_at) return { text: "Never", due: s.owner_joined && checkinDue(s, nowIso) };
  const n = daysSinceCheckin(s, nowIso);
  const when = n <= 0 ? "Today" : n === 1 ? "Yesterday" : `${n} days ago`;
  return { text: [when, s.checkin_by].filter(Boolean).join(" · "), due: n >= CHECKIN_EVERY_DAYS };
}

/** Health column: the ONE worst reason, short ("Stripe paused payouts", "Speed · 3.8s"), never every check joined together. */
export function healthReason(r: HealthRow, nowIso: string): string {
  if (!isOff(r.tone)) return r.why;
  const bad = alertsFor(r.s, nowIso).find((a) => a.level === "bad");
  if (bad && r.tone === "bad") return bad.title;
  const c = COLUMNS.find((k) => r.cells[k].tone === r.tone);
  if (!c) return r.why;
  if (c === "talks") return r.s.checkin_mood === "help" ? "Owner said they need help" : `No check-in in ${r.cells.talks.word}`;
  return `${COLUMN_LABEL[c]} · ${r.cells[c].word}`;
}
