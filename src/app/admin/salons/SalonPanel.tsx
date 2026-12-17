"use client";
// Founder Admin · salon side panel (K, Dec 17): tap a salon row → a panel on the right like the Clients panel (`.cpx`),
// the table stays put. ‹ › = previous / next salon in the view, Esc closes, Open full page ↗ = /admin/salons/<id>.
// Tabs: Checks (the 6 checks, each opens its tab on the salon page) · Timeline (the salon's activity log).
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Segmented } from "@/components/kit";
import StatusIcon from "@/components/StatusIcon";
import { fmtPhone } from "@/lib/onboarding/data";
import { COLUMNS, COLUMN_LABEL, TONE_LABEL, type HealthRow } from "@/lib/admin/signals";
import { healthReason, lastCheckin, stageMeta } from "@/lib/admin/today";
import { MOOD } from "@/lib/admin/health";
import { sampleSalon, type SalonDetail } from "@/lib/admin/salon";
import { ActivityLog, useCached } from "./[id]/SalonPage";
import type { Admin } from "../shell";
import { TAB_OF } from "./SalonsPage";
import { SupportCard } from "../SupportCard";

const Chev = ({ d }: { d: "l" | "r" }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d === "l" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} /></svg>);

export function SalonPanel({ admin, r, next, onClose, onPrev, onNext, onCheckin }: {
  admin: Admin; r: HealthRow; next: { text: string; due: string; hot: boolean };
  onClose: () => void; onPrev?: () => void; onNext?: () => void; onCheckin: () => void;
}) {
  const o = admin.data!;
  const { s } = r;
  const [tab, setTab] = useState<"checks" | "timeline">("checks");
  const detail = useCached<SalonDetail>(admin, `nailpos.admin.salon.${s.salon_id}`, "admin_salon", s.salon_id, () => sampleSalon(s.salon_id, o.now));
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".drawer, .dlg-panel")) onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const st = stageMeta(s, o.now);
  const lc = lastCheckin(s, o.now);
  const first = s.owner_name?.split(" ")[0] ?? "owner";
  const href = (t?: string) => `/admin/salons/${s.salon_id}${t ? `?tab=${t}` : ""}`;
  return (
    <aside className="cpx ap-panel" aria-label={`${s.salon_name} details`} data-testid="salon-panel">
      <button type="button" className="cpx-grab" aria-label="Close" onClick={onClose}><span /></button>
      <div className="drawer-h cpx-h">
        <span className="cpx-nav">
          <Button size="sm" className="act-ic" aria-label="Previous salon" title="Previous salon" disabled={!onPrev} onClick={onPrev} data-testid="panel-prev"><Chev d="l" /></Button>
          <Button size="sm" className="act-ic" aria-label="Next salon" title="Next salon" disabled={!onNext} onClick={onNext} data-testid="panel-next"><Chev d="r" /></Button>
        </span>
        <span className="cpx-nav">
          <Link className="btn sm" href={href()} data-testid="open-full">Open full page ↗</Link>
          <Button variant="ghost" size="sm" aria-label="Close" onClick={onClose} data-testid="panel-close">✕</Button>
        </span>
      </div>
      <div className="cpx-scroll">
        <div className="cpx-who">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="h2 cpx-name" data-testid="panel-name">{s.salon_name}</div>
            <div className="cap cpx-sub">
              {s.owner_name && <span>{s.owner_name}</span>}
              {s.owner_phone && <span className="num">{fmtPhone(s.owner_phone.replace(/^\+1/, ""))}</span>}
              <span>{s.staff === 1 ? "1 person" : `${s.staff ?? 0} people`}</span>
            </div>
          </div>
          {s.owner_phone && <a className="btn primary" href={`tel:${s.owner_phone}`} data-testid="panel-call">Call {first}</a>}
        </div>
        <dl className="cpx-facts">
          <div><dt>Stage</dt><dd>{st.label}{st.sub && <span className="cap"> · {st.sub}</span>}</dd></div>
          <div><dt>Health</dt><dd className="ap-health"><StatusIcon tone={r.tone} size={16} label={TONE_LABEL[r.tone]} />{healthReason(r, o.now)}</dd></div>
          <div><dt>Last check-in</dt><dd>{lc.text}{s.checkin_mood && <span className="cap"> · {MOOD[s.checkin_mood][0]}</span>}
            {s.checkin_note && <span className="cap" style={{ display: "block" }}>“{s.checkin_note}”</span>}</dd></div>
          <div><dt>Next step</dt><dd>{next.text}{next.due && <span className="cap"> · {next.due}</span>}</dd></div>
        </dl>
        <SupportCard admin={admin} salon={s} />
        <div className="cpx-tabs">
          <Segmented label="Panel tabs" value={tab} onChange={setTab} options={[{ value: "checks", label: "Checks" }, { value: "timeline", label: "Timeline" }]} />
        </div>
        <div className="cpx-body">
          {tab === "checks" && (
            <ul className="ap-checks" data-testid="panel-checks">
              {COLUMNS.map((c) => (
                <li key={c}><Link href={href(TAB_OF[c])} className="ap-check" data-testid={`p-${c}`}>
                  <StatusIcon tone={r.cells[c].tone} size={16} />
                  <span className="ap-check-l">{COLUMN_LABEL[c]}</span>
                  <span className="ap-check-w">{r.cells[c].word}<span className="cap">{r.cells[c].tip}</span></span>
                  <span className="ap-chev" aria-hidden="true">›</span>
                </Link></li>
              ))}
            </ul>
          )}
          {tab === "timeline" && <ActivityLog d={detail.d} />}
        </div>
      </div>
      <div className="drawer-f cpx-f">
        <Button block onClick={onCheckin} data-testid="panel-checkin">Log a check-in</Button>
      </div>
    </aside>
  );
}
