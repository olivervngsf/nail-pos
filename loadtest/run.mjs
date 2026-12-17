// PolishOS load test: N fake salons ("Load Test 01" … from loadtest/seed_50_salons.sql) on the TEST database.
// Each salon = 6 open screens, the way a busy salon really runs:
//   front desk  (Calendar + Checkout: bookings, tickets, staff, ready tickets, alerts) — also does the writing
//   owner       (Today: needs attention, staff, bookings; opens Numbers + client search every few minutes)
//   4 tech phones (my bookings + my alerts)
// Every screen holds the live bell (Supabase Realtime, private channel salon:<id>) and pulls on the bell + a 60 s safety timer,
// exactly like src/lib/live.ts. Phases:
//   warm     sign in + connect the bell, first pulls
//   normal   each salon's desk runs one visit every WRITE_NORMAL s (booking arrives → ticket open → paid = 3 writes)
//   busy     same, every WRITE_BUSY s (a very busy Saturday × many)
//   bell-off every screen drops the bell and polls every 5 s (the fallback), visits keep coming
// Also: anonymous booking-page visitors (book_page + book_slots).
// Output: JSON with every call's time (ms), errors, bell connections and how long the bell took to reach the other screens.
// Usage: SB_URL=… SB_KEY=… SALON_FROM=1 SALON_TO=5 node loadtest/run.mjs > out.json
import { createClient } from "@supabase/supabase-js";
import { createHash, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";

const env = (k, d) => process.env[k] ?? d;
const URL = env("SB_URL"), KEY = env("SB_KEY"), PASSWORD = env("LT_PASSWORD", "LoadTest-50-Salons!");
const FROM = +env("SALON_FROM", 1), TO = +env("SALON_TO", 5);
const PH = { warm: +env("WARM_S", 90), normal: +env("NORMAL_S", 240), busy: +env("BUSY_S", 240), belloff: +env("BELLOFF_S", 120) };
const WRITE_NORMAL = +env("WRITE_NORMAL", 120), WRITE_BUSY = +env("WRITE_BUSY", 30);
const OUT = env("OUT", "loadtest-result.json");
const TECHS = 4;

const uuidOf = (s) => { const h = createHash("md5").update(s).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
const pad = (n) => String(n).padStart(2, "0");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (ms) => ms * (0.7 + Math.random() * 0.6);
const t0 = Date.now();
const MENU = [[1, "Regular spa pedicure", 45, 3800], [4, "Regular manicure", 30, 3000], [7, "Gel color manicure", 45, 4500], [13, "Acrylic fill-in", 45, 3800], [16, "Dipping powder - no tips", 60, 4800]];

// ---------- what we measure ----------
let phase = "warm";
const samples = []; // [name, phase, ms, ok]
const errors = {};  // "name: message" → count
const bell = { tried: 0, up: 0, failed: 0, upMs: [], drops: 0, heard: [] }; // heard = ms from write saved → other screen heard the bell
const log = (...a) => console.error(`[${((Date.now() - t0) / 1000).toFixed(0)}s ${phase}]`, ...a);

async function timed(name, fn) {
  const s = performance.now();
  try {
    const r = await fn();
    if (r?.error) throw r.error;
    samples.push([name, phase, Math.round(performance.now() - s), 1]);
    return r?.data ?? r;
  } catch (e) {
    samples.push([name, phase, Math.round(performance.now() - s), 0]);
    const k = `${name}: ${String(e?.message ?? e).slice(0, 120)}`;
    errors[k] = (errors[k] ?? 0) + 1;
    return null;
  }
}

// ---------- one screen ----------
const dayWindow = () => ({ p_from: new Date(Date.now() - 12 * 3600e3).toISOString(), p_to: new Date(Date.now() + 12 * 3600e3).toISOString() });
// Calendar refresh like the app (speed fix B1): first a full read, then only what changed since the last answer
// (30 s overlap), a full re-read every 5 minutes. Same window for the life of the screen, like an open calendar.
async function apptPull(sb, sid, scr) {
  scr.win ??= dayWindow();
  const now = Date.now();
  const since = scr.cur && now - scr.cur.full < 300_000 ? new Date(Date.parse(scr.cur.at) - 30_000).toISOString() : null;
  const r = await timed("appt_changes", () => sb.rpc("appt_changes", { p_salon: sid, ...scr.win, p_since: since }));
  if (r?.at) scr.cur = { at: r.at, full: since ? scr.cur.full : now };
}
const PULLS = {
  desk: (sb, sid, scr) => [
    apptPull(sb, sid, scr),
    timed("tickets_select", () => sb.from("tickets").select("id,number,status,created_at,client:clients(id,name),ticket_lines(id,kind,service_id,staff_id,name,minutes,amount_cents),payments(id,method,status,amount_cents,at)").eq("salon_id", sid).gte("created_at", new Date(Date.now() - 16 * 3600e3).toISOString())),
    timed("today_staff", () => sb.rpc("today_staff", { p_salon: sid })),
    timed("ready_tickets", () => sb.rpc("ready_tickets", { p_salon: sid })),
    timed("my_alerts", () => sb.rpc("my_alerts")),
  ],
  owner: (sb, sid, scr) => [
    timed("today_attention", () => sb.rpc("today_attention", { p_salon: sid })),
    timed("today_staff", () => sb.rpc("today_staff", { p_salon: sid })),
    apptPull(sb, sid, scr),
  ],
  tech: (sb, sid) => [
    timed("my_appts", () => sb.rpc("my_appts", { p_salon: sid, ...dayWindow() })),
    timed("my_alerts", () => sb.rpc("my_alerts")),
  ],
};

class Screen {
  constructor(salon, kind, email) { Object.assign(this, { salon, kind, email, up: false, stop: false, pulling: false, again: false }); }
  async start() {
    this.sb = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: true }, realtime: { params: { eventsPerSecond: 20 } } });
    let res;
    for (let i = 0; i < 6; i++) {
      res = await timed("sign_in", () => this.sb.auth.signInWithPassword({ email: this.email, password: PASSWORD }));
      if (res?.session) break;
      if (String(Object.keys(errors).find((k) => k.startsWith("sign_in")) ?? "").includes("Invalid login")) break; // not seeded
      await sleep(5000 * (i + 1)); // rate limited: back off
    }
    if (!res?.session) { log("sign-in failed", this.email); return false; }
    this.connect();
    this.pull();
    this.timer();
    return true;
  }
  timer() {
    clearInterval(this.iv);
    this.iv = setInterval(() => this.pull(), phase === "belloff" ? 5000 : 60000);
  }
  connect() {
    bell.tried++;
    const at = performance.now();
    void this.sb.realtime.setAuth().then(() => {
      const ch = this.sb.channel(`salon:${this.salon.id}`, { config: { private: true } });
      this.ch = ch;
      ch.on("broadcast", { event: "change" }, () => {
        const w = this.salon.lastWrite;
        if (w && this !== this.salon.desk && this.heardFor !== w && performance.now() - w < 15000) { this.heardFor = w; bell.heard.push(Math.round(performance.now() - w)); }
        clearTimeout(this.soon);
        this.soon = setTimeout(() => this.pull(), 250);
      });
      ch.subscribe((s) => {
        if (s === "SUBSCRIBED") { if (!this.up) { bell.up++; bell.upMs.push(Math.round(performance.now() - at)); } this.up = true; }
        else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") { if (this.up) bell.drops++; else bell.failed++; this.up = false; const k = `bell: ${s}`; errors[k] = (errors[k] ?? 0) + 1; }
      });
    });
  }
  async dropBell() { if (this.ch) { await this.sb.removeChannel(this.ch); this.ch = null; this.up = false; } }
  async pull() {
    if (this.stop) return;
    if (this.pulling) { this.again = true; return; }
    this.pulling = true;
    await Promise.all(PULLS[this.kind](this.sb, this.salon.id, this));
    this.pulling = false;
    if (this.again) { this.again = false; void this.pull(); }
  }
  async close() { this.stop = true; clearInterval(this.iv); await this.dropBell(); await this.sb?.auth.signOut().catch(() => {}); this.sb?.realtime.disconnect(); }
}

// ---------- one salon ----------
function salonOf(n) {
  const id = uuidOf(`lt-salon-${n}`), tag = `lt${pad(n)}`;
  const s = { n, id, slug: `load-${pad(n)}`, desk: null, screens: [], lastWrite: 0,
    deskMember: uuidOf(`lt-m-${n}-2`), techs: Array.from({ length: 6 }, (_, k) => uuidOf(`lt-m-${n}-${k + 3}`)) };
  s.desk = new Screen(s, "desk", `${tag}-desk@load.polishos.test`);
  s.screens = [s.desk, new Screen(s, "owner", `${tag}-owner@load.polishos.test`),
    ...Array.from({ length: TECHS }, (_, k) => new Screen(s, "tech", `${tag}-tech${k + 1}@load.polishos.test`))];
  s.owner = s.screens[1];
  return s;
}

// A visit at the desk: booking arrives → ticket opened → ticket paid (cash). 3 writes, each rings the bell.
async function visit(s) {
  const sb = s.desk.sb, [sv, name, minutes, cents] = MENU[Math.floor(Math.random() * MENU.length)];
  const tech = s.techs[Math.floor(Math.random() * s.techs.length)];
  const c = 1 + Math.floor(Math.random() * 600), client = { id: uuidOf(`lt-c-${s.n}-${c}`), name: `Client ${c}` };
  const now = new Date(), apptId = randomUUID(), tid = randomUUID(), lineId = randomUUID();
  const svc = { serviceId: uuidOf(`lt-svc-${s.n}-${sv}`), name, minutes, cents };
  await timed("appt_save", () => sb.rpc("appt_save", { p: { id: apptId, salonId: s.id, start: now.toISOString(), end: new Date(+now + minutes * 60e3).toISOString(), staffId: tech, client, services: [svc], status: "arrived", source: "walk_in", note: "", arrivedAt: now.toISOString(), updatedAt: now.toISOString() } }));
  s.lastWrite = performance.now();
  await sleep(jitter(8000));
  const ticket = { id: tid, salonId: s.id, createdAt: new Date().toISOString(), note: "", openedBy: s.deskMember, client, seen: [lineId],
    lines: [{ id: lineId, kind: "service", serviceId: svc.serviceId, staffId: tech, name, minutes, cents, priceFrom: false }] };
  await timed("save_ticket_open", () => sb.rpc("save_ticket", { p: ticket }));
  s.lastWrite = performance.now();
  await sleep(jitter(12000));
  const paid = { ...ticket, payment: { id: randomUUID(), method: "cash", givenCents: Math.ceil(cents / 2000) * 2000, at: new Date().toISOString(), takenBy: s.deskMember } };
  await timed("save_ticket_paid", () => sb.rpc("save_ticket", { p: paid }));
  s.lastWrite = performance.now();
}

async function salonLoop(s) {
  await sleep(Math.random() * 10000);
  let lastOwnerExtra = 0;
  while (phase !== "done") {
    if (phase === "normal" || phase === "busy" || phase === "belloff") {
      void visit(s);
      if (Date.now() - lastOwnerExtra > jitter(180000)) { // owner opens Numbers + searches a client every ~3 min
        lastOwnerExtra = Date.now();
        const o = s.owner.sb, d = s.desk.sb;
        void timed("numbers_facts", () => o.rpc("numbers_facts", { p_salon: s.id, p_from: new Date(Date.now() - 30 * 864e5).toISOString(), p_to: new Date().toISOString() }));
        void timed("client_list", () => d.rpc("client_list", { p_salon: s.id, p_filter: null, p_q: "Ng" }));
        void timed("client_profile", () => d.rpc("client_profile", { p_client: uuidOf(`lt-c-${s.n}-${1 + Math.floor(Math.random() * 600)}`) }));
      }
    }
    await sleep(jitter((phase === "busy" ? WRITE_BUSY : WRITE_NORMAL) * 1000));
  }
}

async function bookingPage(salons) {
  const anon = createClient(URL, KEY, { auth: { persistSession: false } });
  const day = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  while (phase !== "done") {
    if (phase !== "warm") {
      const s = salons[Math.floor(Math.random() * salons.length)];
      await timed("book_page", () => anon.rpc("book_page", { p_slug: s.slug }));
      await timed("book_slots", () => anon.rpc("book_slots", { p_slug: s.slug, p_day: day, p_staff: null, p_minutes: 45 }));
    }
    await sleep(jitter(6000));
  }
}

// ---------- run ----------
const salons = [];
for (let n = FROM; n <= TO; n++) salons.push(salonOf(n));
const screens = salons.flatMap((s) => s.screens);
log(`salons ${FROM}-${TO}: ${screens.length} screens`);

// Sign in spread over the warm phase (auth limits sign-ins per network address).
const gap = Math.max(300, (PH.warm * 1000 * 0.7) / screens.length);
const started = [];
for (const sc of screens) { started.push(sc.start()); await sleep(gap); }
const ok = (await Promise.all(started)).filter(Boolean).length;
log(`signed in ${ok}/${screens.length}, bell up ${bell.up}`);
if (!ok) {
  writeFileSync(OUT, JSON.stringify({ salons: [FROM, TO], screens: screens.length, signedIn: 0, bellUpAtWarm: 0, bell, errors, samples, settings: { PH, WRITE_NORMAL, WRITE_BUSY }, ms: Date.now() - t0 }));
  log("nobody could sign in: is loadtest/seed_50_salons.sql run on the test database?");
  process.exit(1);
}
const loops = salons.map(salonLoop);
const pages = bookingPage(salons);

const left = (PH.warm * 1000) - (Date.now() - t0);
if (left > 0) await sleep(left);
const bellAtWarm = bell.up;
phase = "normal"; log("normal"); await sleep(PH.normal * 1000);
phase = "busy"; log("busy"); await sleep(PH.busy * 1000);
phase = "belloff"; log("bell off: every screen polls every 5 s");
await Promise.all(screens.map((sc) => sc.dropBell()));
screens.forEach((sc) => sc.timer());
await sleep(PH.belloff * 1000);
phase = "done"; log("done");
await sleep(25000); // let the last visits finish (they are measured as belloff)
await Promise.all(screens.map((sc) => sc.close()));
await Promise.race([Promise.all([...loops, pages]), sleep(5000)]);

const result = { salons: [FROM, TO], screens: screens.length, signedIn: ok, bellUpAtWarm: bellAtWarm, bell, errors, samples, settings: { PH, WRITE_NORMAL, WRITE_BUSY }, ms: Date.now() - t0 };
writeFileSync(OUT, JSON.stringify(result));
log(`wrote ${OUT}: ${samples.length} calls, ${Object.values(errors).reduce((a, b) => a + b, 0)} errors`);
process.exit(0);
