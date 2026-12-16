"use client";
// Admin · Waitlist: everyone who joined at polishosapp.com/waitlist, newest first. Confirmed = tapped the link in the
// confirm email. Each person has a status (New → Contacted → Demo booked / Not a fit) + a short note; Remove hides them.
// Tap a row = details box with the history (who + when for every change, notes added never overwritten). Data: admin_waitlist() + admin_waitlist_save() (platform admins only;
// migrations 20270303000001_waitlist + 20270304000001_waitlist_manage + 20270305000001_waitlist_log).
import { useEffect, useMemo, useState } from "react";
import { rpc } from "@/lib/auth";
import { Button, Chip, Dialog, ListCard, ListRow, Segmented } from "@/components/kit";
import StatusIcon from "@/components/StatusIcon";
import { STATUSES, logLine, roleLabel, statusOf, waitlistCsv, type WaitLog, type WaitRow, type WaitStatus } from "@/lib/waitlist";
import { AdminShell, useAdmin } from "../shell";

const SAMPLE: WaitRow[] = [
  { id: "s1", email: "lan@lotusnails.example", role: "owner", techs: "5-10", src: "instagram", status: "new", note: null, confirmed_at: "2026-12-16T18:05:00Z", created_at: "2026-12-16T18:00:00Z" },
  { id: "s2", email: "kim.tech@example.com", role: "tech", techs: null, src: null, status: "contacted", note: "Works at Mai Nails, asked her owner.", confirmed_at: null, created_at: "2026-12-15T21:10:00Z" },
];
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
type Show = "all" | "new" | "owner" | "confirmed";

export default function AdminWaitlist() {
  const admin = useAdmin();
  const [rows, setRows] = useState<WaitRow[] | null>(null);
  const [show, setShow] = useState<Show>("all");
  const [open, setOpen] = useState<WaitRow | null>(null);
  useEffect(() => {
    if (admin.gate === "demo") setRows(SAMPLE);
    if (admin.gate === "live") rpc<WaitRow[]>("admin_waitlist").then(setRows, (e) => { admin.say((e as Error).message); setRows([]); });
  }, [admin.gate]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => (rows ?? []).filter((r) =>
    show === "all" ? true : show === "new" ? statusOf(r.status).value === "new" : show === "owner" ? r.role === "owner" || r.role === "manager" : !!r.confirmed_at), [rows, show]);
  const confirmed = (rows ?? []).filter((r) => r.confirmed_at).length;
  const fresh = (rows ?? []).filter((r) => statusOf(r.status).value === "new").length;
  const csv = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([waitlistCsv(shown)], { type: "text/csv" }));
    a.download = `polishos-waitlist-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };

  // One save: status, note or remove. Screen changes at once; on failure it goes back + says why.
  const save = async (r: WaitRow, change: { status?: WaitStatus; note?: string; remove?: boolean }) => {
    const before = rows;
    setRows((rs) => (rs ?? []).flatMap((x) => (x.id !== r.id ? [x] : change.remove ? [] : [{ ...x, ...(change.status ? { status: change.status } : {}), ...(change.note !== undefined ? { note: change.note.trim() || null } : {}) }])));
    if (admin.gate !== "live" || !r.id) return true;
    try {
      await rpc("admin_waitlist_save", { p_id: r.id, p_status: change.status ?? null, p_note: change.note ?? null, p_remove: !!change.remove });
      return true;
    } catch (e) { setRows(before); admin.say((e as Error).message); return false; }
  };

  return (
    <AdminShell tab="waitlist" admin={admin} title="Waitlist" actions={<Button size="sm" onClick={csv} disabled={!shown.length} data-testid="wl-csv">Download CSV</Button>}>
      <section style={{ display: "flex", flexDirection: "column", gap: 12 }} data-testid="admin-waitlist">
        <h1 className="h1">Waitlist</h1>
        <p className="cap">{rows ? `${rows.length} joined · ${confirmed} confirmed their email · ${fresh} new.` : "Loading…"} From polishosapp.com/waitlist.</p>
        <Segmented label="Show" value={show} onChange={setShow} options={[{ value: "all", label: "Everyone" }, { value: "new", label: "New" }, { value: "owner", label: "Owners + managers" }, { value: "confirmed", label: "Confirmed" }]} />
        <ListCard>
          {shown.map((r) => {
            const st = statusOf(r.status);
            return (
              <ListRow key={r.email} title={r.email} onClick={() => setOpen(r)} data-testid="wl-row"
                meta={[roleLabel(r.role), r.techs ? `${r.techs.replace("-", "–")} techs` : null, r.src ? `from ${r.src}` : null, r.confirmed_at ? "confirmed" : "not confirmed yet", r.note].filter(Boolean).join(" · ")}
                value={day(r.created_at)}
                trail={<span className="cap" style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", margin: 0 }}><StatusIcon tone={st.tone} />{st.label}</span>} />
            );
          })}
          {rows && !shown.length && <ListRow title={<span className="cap">{show === "new" ? "Nobody new. You're all caught up." : "Nobody here yet. Share polishosapp.com/waitlist."}</span>} />}
        </ListCard>
      </section>
      {open && <Details row={open} demo={admin.gate !== "live"} onClose={() => setOpen(null)} onSave={save} />}
    </AdminShell>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function Details({ row, demo, onClose, onSave }: { row: WaitRow; demo: boolean; onClose: () => void; onSave: (r: WaitRow, c: { status?: WaitStatus; note?: string; remove?: boolean }) => Promise<boolean> }) {
  const [status, setStatus] = useState<WaitStatus>(statusOf(row.status).value);
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState(false);
  const [log, setLog] = useState<WaitLog[] | null>(null);
  // History: every status change, note and remove, newest first, with the admin's name (Oliver, Dec 16).
  useEffect(() => {
    if (demo || !row.id) { setLog(row.id === "s2" ? [{ kind: "note", value: row.note ?? "", by_name: "Elang", at: "2026-12-16T17:40:00Z" }, { kind: "status", value: "contacted", by_name: "Elang", at: "2026-12-16T17:38:00Z" }] : []); return; }
    rpc<WaitLog[]>("admin_waitlist_log", { p_id: row.id }).then(setLog, () => setLog([]));
  }, [row.id, row.note, demo]);
  // After a save: live = read the history again (the server wrote the admin's real name); test copy = add it here.
  const add = (l: Omit<WaitLog, "at" | "by_name">) => {
    if (!demo && row.id) { void rpc<WaitLog[]>("admin_waitlist_log", { p_id: row.id }).then(setLog, () => undefined); return; }
    setLog((x) => [{ ...l, by_name: "You", at: new Date().toISOString() }, ...(x ?? [])]);
  };
  const pick = async (s: WaitStatus) => {
    if (s === status) return;
    setStatus(s);
    if (await onSave(row, { status: s })) add({ kind: "status", value: s });
  };
  const addNote = async () => {
    const n = note.trim();
    if (!n) return;
    if (await onSave(row, { note: n })) { add({ kind: "note", value: n }); setNote(""); }
  };
  return (
    <Dialog title={row.email} onClose={onClose} testId="wl-details"
      footer={ask
        ? <><Button onClick={() => setAsk(false)}>Keep</Button><Button variant="primary" className="ad-danger-yes" data-testid="wl-remove-yes" onClick={async () => { if (await onSave(row, { remove: true })) onClose(); }}>Yes, remove</Button></>
        : <><Button variant="ghost" className="ad-danger" data-testid="wl-remove" onClick={() => setAsk(true)}>Remove</Button><Button variant="primary" onClick={onClose} data-testid="wl-done">Done</Button></>}>
      <p className="cap" style={{ margin: 0 }}>
        {[roleLabel(row.role), row.techs ? `${row.techs.replace("-", "–")} techs` : null, row.src ? `from ${row.src}` : null].filter(Boolean).join(" · ")}
        <br />{row.confirmed_at ? "Confirmed their email" : "Hasn't confirmed their email yet"}
      </p>
      <div role="group" aria-label="Status" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {STATUSES.map((s) => <Chip key={s.value} on={status === s.value} aria-pressed={status === s.value} onClick={() => void pick(s.value)} data-testid={`wl-st-${s.value}`}>{s.label}</Chip>)}
      </div>
      <label className="lbl" htmlFor="wl-note">Add a note</label>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <textarea id="wl-note" className="inp" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Called, visit Friday 2 PM" data-testid="wl-note" style={{ resize: "vertical", minHeight: 64, flex: 1 }} />
        <Button onClick={() => void addNote()} disabled={!note.trim()} data-testid="wl-add-note">Add</Button>
      </div>
      <div className="lbl" style={{ marginTop: 4 }}>History</div>
      <ol className="wl-log" data-testid="wl-log">
        {(log ?? []).map((l, i) => (
          <li key={i}>
            <span className="wl-log-t">{logLine(l)}</span>
            <span className="cap">{l.by_name} · {when(l.at)}</span>
          </li>
        ))}
        <li><span className="wl-log-t">Joined the waitlist</span><span className="cap">{row.src ? `From ${row.src}` : "Website"} · {when(row.created_at)}</span></li>
      </ol>
      {ask && <p className="hint err" style={{ margin: 0 }}>Remove {row.email} from the list? They won&apos;t show here or in the CSV. The history is kept.</p>}
    </Dialog>
  );
}
