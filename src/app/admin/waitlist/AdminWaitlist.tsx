"use client";
// Admin · Waitlist: everyone who joined at polishosapp.com/waitlist, newest first. Confirmed = tapped the link in the
// confirm email. Owners first when we call. CSV for a mailing tool later. Data: admin_waitlist() (platform admins only;
// migration 20270303000001_waitlist).
import { useEffect, useMemo, useState } from "react";
import { rpc } from "@/lib/auth";
import { Button, ListCard, ListRow, Segmented } from "@/components/kit";
import StatusIcon from "@/components/StatusIcon";
import { roleLabel, waitlistCsv, type WaitRow } from "@/lib/waitlist";
import { AdminShell, useAdmin } from "../shell";

const SAMPLE: WaitRow[] = [
  { email: "lan@lotusnails.example", role: "owner", techs: "5-10", src: "instagram", confirmed_at: "2026-12-16T18:05:00Z", created_at: "2026-12-16T18:00:00Z" },
  { email: "kim.tech@example.com", role: "tech", techs: null, src: null, confirmed_at: null, created_at: "2026-12-15T21:10:00Z" },
];
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
type Show = "all" | "owner" | "confirmed";

export default function AdminWaitlist() {
  const admin = useAdmin();
  const [rows, setRows] = useState<WaitRow[] | null>(null);
  const [show, setShow] = useState<Show>("all");
  useEffect(() => {
    if (admin.gate === "demo") setRows(SAMPLE);
    if (admin.gate === "live") rpc<WaitRow[]>("admin_waitlist").then(setRows, (e) => { admin.say((e as Error).message); setRows([]); });
  }, [admin.gate]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => (rows ?? []).filter((r) => show === "all" || (show === "owner" ? r.role === "owner" || r.role === "manager" : !!r.confirmed_at)), [rows, show]);
  const confirmed = (rows ?? []).filter((r) => r.confirmed_at).length;
  const csv = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([waitlistCsv(shown)], { type: "text/csv" }));
    a.download = `polishos-waitlist-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };

  return (
    <AdminShell tab="waitlist" admin={admin} title="Waitlist" actions={<Button size="sm" onClick={csv} disabled={!shown.length} data-testid="wl-csv">Download CSV</Button>}>
      <section style={{ display: "flex", flexDirection: "column", gap: 12 }} data-testid="admin-waitlist">
        <h1 className="h1">Waitlist</h1>
        <p className="cap">{rows ? `${rows.length} joined · ${confirmed} confirmed their email.` : "Loading…"} From polishosapp.com/waitlist.</p>
        <Segmented label="Show" value={show} onChange={setShow} options={[{ value: "all", label: "Everyone" }, { value: "owner", label: "Owners + managers" }, { value: "confirmed", label: "Confirmed" }]} />
        <ListCard>
          {shown.map((r) => (
            <ListRow key={r.email} title={r.email}
              meta={[roleLabel(r.role), r.techs ? `${r.techs.replace("-", "–")} techs` : null, r.src ? `from ${r.src}` : null].filter(Boolean).join(" · ")}
              value={day(r.created_at)}
              trail={<StatusIcon tone={r.confirmed_at ? "good" : "watch"} label={r.confirmed_at ? "Confirmed" : "Not confirmed yet"} />} />
          ))}
          {rows && !shown.length && <ListRow title={<span className="cap">Nobody here yet. Share polishosapp.com/waitlist.</span>} />}
        </ListCard>
      </section>
    </AdminShell>
  );
}
