"use client";
// Onboarding part 5 (Dec 16): Founder Admin fills a new salon in before the owner opens the invite.
// Hours, the menu (read from the salon's website, or the nail template) and the team. The owner's
// 3-step setup starts from these rows and only checks them ("Looks right"). Locked once the owner joined.
import { useCallback, useEffect, useMemo, useState } from "react";
import { rpc } from "@/lib/auth";
import { DAYS, NAIL_TEMPLATE, defaultHours, fmtPhone, fmtPrice, type Hours, type PayType, type Role } from "@/lib/onboarding/data";
import { ROLE_IN, ROLE_OUT, hoursIn, payIn, payOut, type DbService, type DbStaff, type InviteFacts } from "@/lib/onboarding/prefill";
import { importMenu } from "@/app/setup/menuImport";
import { Avatar, Button, Dialog, ListCard, ListRow, Segmented, Skeleton, Switch } from "@/components/kit";
import { TimePicker } from "@/components/kit/TimePicker";
import StatusIcon from "@/components/StatusIcon";
import { isLive, type SalonFacts } from "@/lib/admin/health";
import type { Admin } from "../../shell";

type Setup = InviteFacts & { setup_step: number; owner_joined: boolean };
type Person = { id: string; name: string; phone: string; role: Exclude<Role, "Owner">; pay: PayType };
type Draft = { hours: Hours[]; services: DbService[]; staff: Person[] };

const uuid = () => crypto.randomUUID();
const phoneOk = (p: string) => p.replace(/\D/g, "").length === 10;
const e164 = (p: string) => "+1" + p.replace(/\D/g, "").slice(-10);
const draftOf = (x: Setup | null): Draft => ({
  hours: x?.hours?.length === 7 ? hoursIn(x.hours) : defaultHours(),
  services: x?.services ?? [],
  staff: (x?.staff ?? []).map((m: DbStaff) => ({ id: m.id, name: m.name, phone: fmtPhone(m.phone.replace(/^\+1/, "")), role: ROLE_IN[m.role] ?? "Tech", pay: payIn(m.payType) })),
});
const sample = (s: SalonFacts): Setup => ({ name: s.salon_name, owner_name: s.owner_name, setup_step: s.setup_step, owner_joined: !!s.owner_joined, hours: null, services: [], staff: [] });
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : `${m} min ago`; };

export default function SetupTab({ s, admin }: { s: SalonFacts; admin: Admin }) {
  const [base, setBase] = useState<Setup | null>(null);
  const [d, setD] = useState<Draft>(draftOf(null));
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const live = admin.gate === "live";
  const load = useCallback(async () => {
    if (admin.gate === "demo") { const x = sample(s); setBase(x); setD(draftOf(x)); return; }
    if (!live) return;
    try { const x = await rpc<Setup>("admin_setup_get", { p_salon: s.salon_id }); setBase(x); setD(draftOf(x)); }
    catch (e) { admin.say((e as Error).message); }
  }, [admin, live, s]);
  useEffect(() => { void load(); }, [admin.gate]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = useMemo(() => !!base && JSON.stringify(d) !== JSON.stringify(draftOf(base)), [d, base]);
  const first = (s.owner_name ?? "the owner").split(" ")[0];
  if (!base) return <section className="card pad" data-testid="tab-body-setup"><Skeleton lines={4} /></section>;

  const done = base.setup_step >= 9 || isLive(s);
  const locked = done || base.owner_joined;
  const save = async () => {
    if (!live) { setBase({ ...base, hours: d.hours.map((h) => ({ on: h.on, open: h.open, close: h.close })), services: d.services, staff: d.staff.map(toDb) }); setSavedAt(Date.now()); return admin.say("Test version: saved on this device only."); }
    setBusy(true);
    try {
      const x = await rpc<Setup>("admin_prefill_setup", { p_salon: s.salon_id, p: {
        hours: d.hours.map((h) => ({ on: h.on, open: h.open, close: h.close })),
        services: d.services,
        staff: d.staff.map(toDb),
      } });
      setBase(x); setD(draftOf(x)); setSavedAt(Date.now());
      admin.say(`Saved. ${first}'s setup starts with ${x.services?.length ?? 0} services and ${x.staff?.length ?? 0} people.`);
    } catch (e) { admin.say((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <section className="card pad su-card" data-testid="tab-body-setup">
      <div className="su-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 className="h2" style={{ margin: 0, fontSize: 16 }}>Fill in before the invite</h2>
          <p className="cap" style={{ margin: "4px 0 0" }}>
            {locked ? (done ? "Setup is finished. The owner changes these in Settings now." : `${first} joined and is setting up. They change these now.`)
              : `${first} opens setup with these filled in and only checks them.`}
          </p>
        </div>
        <span className="su-state" data-testid="setup-state"><StatusIcon tone={locked ? "none" : dirty ? "watch" : "good"} size={16} />
          {locked ? (done ? "Done" : "Owner joined") : dirty ? "Not saved" : savedAt ? `Saved ${ago(savedAt)}` : "Ready"}</span>
        {!locked && <Button variant="primary" disabled={!dirty || busy} onClick={() => void save()} data-testid="setup-save">{busy ? "Saving…" : `Save for ${first}`}</Button>}
      </div>
      <fieldset className="su-body" disabled={locked}>
        <HoursPart hours={d.hours} set={(hours) => setD({ ...d, hours })} />
        <MenuPart services={d.services} set={(services) => setD({ ...d, services })} live={live} say={admin.say} locked={locked} />
        <TeamPart staff={d.staff} set={(staff) => setD({ ...d, staff })} say={admin.say} ownerPhone={s.owner_phone ?? ""} locked={locked} />
      </fieldset>
    </section>
  );
}
const toDb = (m: Person) => ({ id: m.id, name: m.name.trim(), phone: e164(m.phone), role: ROLE_OUT[m.role], ...payOut(m.pay) });

function HoursPart({ hours, set }: { hours: Hours[]; set: (h: Hours[]) => void }) {
  const up = (i: number, p: Partial<Hours>) => set(hours.map((h, j) => (j === i ? { ...h, ...p } : h)));
  return (
    <div className="su-part" data-testid="setup-hours">
      <h3 className="su-h">Hours</h3>
      <div className="su-hours">
        {hours.map((h, i) => (
          <div key={h.day} className={`su-day ${h.on ? "" : "off"}`}>
            <span className="su-dname">{DAYS[i]}</span>
            <Switch on={h.on} onChange={(on) => up(i, { on })} label={`Open on ${DAYS[i]}`} />
            {h.on ? <span className="su-times">
              <TimePicker value={h.open} onChange={(v) => up(i, { open: v })} label={`${DAYS[i]} opens`} />
              <span className="cap">to</span>
              <TimePicker value={h.close} min={h.open} onChange={(v) => up(i, { close: v })} label={`${DAYS[i]} closes`} />
            </span> : <span className="cap">Closed</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function MenuPart({ services, set, live, say, locked }: { services: DbService[]; set: (v: DbService[]) => void; live: boolean; say: (m: string) => void; locked: boolean }) {
  const [url, setUrl] = useState("");
  const [reading, setReading] = useState(false);
  const [edit, setEdit] = useState<DbService | null>(null);
  const read = async () => {
    if (!url.trim()) return say("Paste the salon's website or booking link first.");
    if (!live) { set(template()); return say("Test version: filled the nail template instead."); }
    setReading(true);
    try {
      const r = await importMenu({ url: url.trim() });
      set(r.services.map((x) => ({ id: x.id!, cat: x.cat, name: x.name, minutes: x.minutes, priceCents: x.priceCents, priceFrom: !!x.priceFrom })));
      say(`Found ${r.services.length} services${r.note ? ` · ${r.note}` : ""}. Check prices before saving.`);
    } catch (e) { say((e as Error).message); }
    finally { setReading(false); }
  };
  const groups = [...new Set(services.map((x) => x.cat).filter(Boolean))];
  return (
    <div className="su-part" data-testid="setup-menu">
      <h3 className="su-h">Menu <span className="cap">{services.length ? `${services.length} services` : "none yet"}</span></h3>
      {!locked && <div className="su-read">
        <label className="lbl" htmlFor="su-url">Salon website or booking link</label>
        <div className="su-read-row">
          <input id="su-url" className="inp" inputMode="url" placeholder="cosmonailswildwood.com/services" value={url} onChange={(e) => setUrl(e.target.value)} data-testid="setup-url" />
          <Button onClick={() => void read()} disabled={reading} data-testid="setup-read">{reading ? "Reading… up to 30 s" : "Read menu"}</Button>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => set(template())} data-testid="setup-template">Use the nail template</button>
      </div>}
      {services.length > 0 && <ListCard>
        {groups.concat(services.some((x) => !x.cat) ? [""] : []).map((g) => services.filter((x) => x.cat === g).map((x) => (
          <ListRow key={x.id} title={x.name} meta={`${g || "No group"} · ${x.minutes} min`} value={fmtPrice(x)} onClick={locked ? undefined : () => setEdit(x)} data-testid="setup-svc" />
        )))}
      </ListCard>}
      {!locked && <button type="button" className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => setEdit({ id: uuid(), cat: groups.at(-1) ?? "", name: "", minutes: 30, priceCents: 0 })} data-testid="setup-svc-add">+ Add a service</button>}
      {edit && <ServiceBox s={edit} groups={groups} onClose={() => setEdit(null)}
        onSave={(v) => { set(services.some((x) => x.id === v.id) ? services.map((x) => (x.id === v.id ? v : x)) : [...services, v]); setEdit(null); }}
        onRemove={services.some((x) => x.id === edit.id) ? () => { set(services.filter((x) => x.id !== edit.id)); setEdit(null); } : undefined} />}
    </div>
  );
}
const template = (): DbService[] => NAIL_TEMPLATE.map((x) => ({ id: uuid(), cat: x.cat, name: x.name, minutes: x.minutes, priceCents: x.priceCents, priceFrom: !!x.priceFrom }));

function ServiceBox({ s, groups, onClose, onSave, onRemove }: { s: DbService; groups: string[]; onClose: () => void; onSave: (v: DbService) => void; onRemove?: () => void }) {
  const [v, setV] = useState(s);
  const [price, setPrice] = useState(s.priceCents ? (s.priceCents / 100).toFixed(s.priceCents % 100 ? 2 : 0) : "");
  const ok = v.name.trim() && v.minutes > 0;
  return (
    <Dialog title={onRemove ? "Change service" : "Add a service"} onClose={onClose} testId="setup-svc-box" footer={<>
      {onRemove ? <button type="button" className="btn" style={{ color: "var(--red-text)" }} onClick={onRemove}>Remove</button> : <button type="button" className="btn" onClick={onClose}>Cancel</button>}
      <span style={{ flex: 1 }} />
      <button type="button" className="btn primary" disabled={!ok} onClick={() => onSave({ ...v, name: v.name.trim(), priceCents: Math.round((Number(price) || 0) * 100) })} data-testid="setup-svc-save">{onRemove ? "Save" : "Add service"}</button>
    </>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div><label className="lbl" htmlFor="sv-n">Name</label><input id="sv-n" className="inp" autoFocus value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
        <div><label className="lbl" htmlFor="sv-g">Group</label><input id="sv-g" className="inp" list="sv-groups" value={v.cat} onChange={(e) => setV({ ...v, cat: e.target.value })} />
          <datalist id="sv-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist></div>
        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}><label className="lbl" htmlFor="sv-m">Minutes</label><input id="sv-m" className="inp" inputMode="numeric" value={v.minutes || ""} onChange={(e) => setV({ ...v, minutes: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></div>
          <div style={{ flex: 1 }}><label className="lbl" htmlFor="sv-p">Price $</label><input id="sv-p" className="inp" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} /></div>
        </div>
        <label style={{ display: "flex", gap: 10, alignItems: "center" }}><Switch on={!!v.priceFrom} onChange={(on) => setV({ ...v, priceFrom: on })} label="From price" /><span>From price (desk sets the final price)</span></label>
      </div>
    </Dialog>
  );
}

function TeamPart({ staff, set, say, ownerPhone, locked }: { staff: Person[]; set: (v: Person[]) => void; say: (m: string) => void; ownerPhone: string; locked: boolean }) {
  const blank = { name: "", phone: "", role: "Tech" as Person["role"], pay: "Commission 60%" as PayType };
  const [n, setN] = useState(blank);
  const [tried, setTried] = useState(false);
  const add = () => {
    setTried(true);
    if (!n.name.trim() || !phoneOk(n.phone)) return;
    const dig = n.phone.replace(/\D/g, "").slice(-10);
    if (staff.some((m) => m.phone.replace(/\D/g, "").slice(-10) === dig) || ownerPhone.replace(/\D/g, "").slice(-10) === dig) return say("That phone is already on the team.");
    set([...staff, { id: uuid(), ...n, name: n.name.trim() }]); setN(blank); setTried(false);
  };
  const role = (r: Person["role"]) => (r === "Front desk" ? "Front desk" : r);
  return (
    <div className="su-part" data-testid="setup-team">
      <h3 className="su-h">Team <span className="cap">{staff.length ? `${staff.length} people · invited when the owner finishes setup` : "the owner can add people too"}</span></h3>
      {staff.length > 0 && <ListCard>
        {staff.map((m) => <ListRow key={m.id} lead={<Avatar name={m.name} />} title={m.name} meta={`${role(m.role)} · ${m.pay} · ••${m.phone.replace(/\D/g, "").slice(-4)}`}
          trail={locked ? undefined : <button type="button" className="btn sm" aria-label={`Remove ${m.name}`} onClick={() => set(staff.filter((x) => x.id !== m.id))}>Remove</button>} data-testid="setup-person" />)}
      </ListCard>}
      {!locked && <form className="su-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div><label className="lbl" htmlFor="su-n">Name</label><input id="su-n" className={`inp ${tried && !n.name.trim() ? "err" : ""}`} autoComplete="off" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} data-testid="setup-name" /></div>
        <div><label className="lbl" htmlFor="su-p">Mobile</label><input id="su-p" className={`inp ${tried && !phoneOk(n.phone) ? "err" : ""}`} inputMode="tel" autoComplete="off" value={n.phone} onChange={(e) => setN({ ...n, phone: fmtPhone(e.target.value) })} data-testid="setup-phone" /></div>
        <div><span className="lbl">Role</span><Segmented label="Role" value={n.role} onChange={(r) => setN({ ...n, role: r })}
          options={[{ value: "Tech", label: "Tech" }, { value: "Front desk", label: "Front desk" }, { value: "Manager", label: "Manager" }]} /></div>
        <div><span className="lbl">Pay</span><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {(["Commission 60%", "Hourly $16", "Booth rent"] as PayType[]).map((p) => <button key={p} type="button" className={`chip ${n.pay === p ? "on" : ""}`} aria-pressed={n.pay === p} onClick={() => setN({ ...n, pay: p })}>{p}</button>)}
        </div></div>
        {tried && (!n.name.trim() || !phoneOk(n.phone)) && <div className="hint err" role="alert">{!n.name.trim() ? "Add their name." : "Add a 10-digit mobile number."}</div>}
        <button type="submit" className="btn" style={{ alignSelf: "flex-start" }} data-testid="setup-add">{n.name.trim() ? `Add ${n.name.trim().split(" ")[0]}` : "Add person"}</button>
      </form>}
    </div>
  );
}
