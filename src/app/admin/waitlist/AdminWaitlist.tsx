"use client";
// Admin · Waitlist: everyone who joined at polishosapp.com/waitlist, newest first. Confirmed = tapped the link in the
// confirm email. Each person has a status (New → Contacted → Demo booked / Not a fit) + a short note; Remove hides them.
// Tap a row = details box. Data: admin_waitlist() + admin_waitlist_save() (platform admins only;
// migrations 20270303000001_waitlist + 20270304000001_waitlist_manage).
import { useEffect, useMemo, useState } from "react";
import { rpc } from "@/lib/auth";
import { Button, Chip, Dialog, ListCard, ListRow, Segmented } from "@/components/kit";
import StatusIcon from "@/components/StatusIcon";
import { STATUSES, roleLabel, statusOf, waitlistCsv, type WaitRow, type WaitStatus } from "@/lib/waitlist";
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
      {open && <Details row={open} onClose={() => setOpen(null)} onSave={save} />}
    </AdminShell>
  );
}

function Details({ row, onClose, onSave }: { row: WaitRow; onClose: () => void; onSave: (r: WaitRow, c: { status?: WaitStatus; note?: string; remove?: boolean }) => Promise<boolean> }) {
  const [status, setStatus] = useState<WaitStatus>(statusOf(row.status).value);
  const [note, setNote] = useState(row.note ?? "");
  const [ask, setAsk] = useState(false);
  const pick = (s: WaitStatus) => { setStatus(s); void onSave(row, { status: s }); };   // a chip saves on tap
  const saveNote = () => { if (note.trim() !== (row.note ?? "")) void onSave(row, { note }); };
  const close = () => { saveNote(); onClose(); };
  return (
    <Dialog title={row.email} onClose={close} testId="wl-details"
      footer={ask
        ? <><Button onClick={() => setAsk(false)}>Keep</Button><Button variant="primary" className="ad-danger-yes" data-testid="wl-remove-yes" onClick={async () => { if (await onSave(row, { remove: true })) onClose(); }}>Yes, remove</Button></>
        : <><Button variant="ghost" className="ad-danger" data-testid="wl-remove" onClick={() => setAsk(true)}>Remove</Button><Button variant="primary" onClick={close} data-testid="wl-done">Done</Button></>}>
      <p className="cap" style={{ margin: 0 }}>
        {[roleLabel(row.role), row.techs ? `${row.techs.replace("-", "–")} techs` : null, row.src ? `from ${row.src}` : null].filter(Boolean).join(" · ")}
        <br />Joined {day(row.created_at)} · {row.confirmed_at ? "confirmed their email" : "hasn't confirmed their email yet"}
      </p>
      <div role="group" aria-label="Status" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {STATUSES.map((s) => <Chip key={s.value} on={status === s.value} aria-pressed={status === s.value} onClick={() => pick(s.value)} data-testid={`wl-st-${s.value}`}>{s.label}</Chip>)}
      </div>
      <label className="lbl" htmlFor="wl-note">Note</label>
      <textarea id="wl-note" className="inp" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} onBlur={saveNote}
        placeholder="e.g. Called Dec 18, visit Friday" data-testid="wl-note" style={{ resize: "vertical", minHeight: 88 }} />
      {ask && <p className="hint err" style={{ margin: 0 }}>Remove {row.email} from the list? They won&apos;t show here or in the CSV.</p>}
    </Dialog>
  );
}
