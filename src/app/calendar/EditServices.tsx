"use client";
// Edit services on a booking (booking details drawer): remove a service, add one from the menu (search by name
// or code), Save. Same start; the end follows the new length. Works offline (saved through the outbox).
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, ListCard, ListRow } from "@/components/kit";
import { formatCents } from "@/lib/money";
import type { Desk } from "@/lib/desk";
import { putAppt, type Appt, type ApptService } from "@/lib/booking/appts";
import { codeHits, withCodes } from "@/lib/booking/serviceCodes";
import { totalCents, totalMinutes, withServices } from "@/lib/booking/editServices";

export function EditServices({ desk, a, onDone, say }: { desk: Desk; a: Appt; onDone: () => void; say: (s: string, undo?: () => void) => void }) {
  const t = useTranslations("calendar");
  const [svcs, setSvcs] = useState<ApptService[]>(a.services);
  const [q, setQ] = useState("");
  const coded = useMemo(() => withCodes(desk.services), [desk.services]);
  const ql = q.trim().toLowerCase();
  const hits = codeHits(q, coded);
  const found = ql ? (hits.length ? hits : coded.filter((s) => s.name.toLowerCase().includes(ql))).slice(0, 6) : [];
  const changed = JSON.stringify(svcs) !== JSON.stringify(a.services);
  const save = () => {
    const before = { ...a };
    putAppt(withServices(a, svcs));
    say(t("svcSaved", { n: svcs.length, min: totalMinutes(svcs) }), () => putAppt(before));
    onDone();
  };
  return (
    <div className="ad-edit" data-testid="svc-edit">
      <ListCard>
        {svcs.map((s, i) => <ListRow key={i} className="ad-svc" title={s.name} meta={t("min", { n: s.minutes })} value={formatCents(s.cents)}
          trail={<button type="button" className="ad-x" aria-label={t("svcRemove", { name: s.name })} data-testid="svc-remove"
            disabled={svcs.length === 1} onClick={() => setSvcs((x) => x.filter((_, j) => j !== i))}>×</button>} />)}
        <ListRow kind="total" className="ad-total" title={t("totalPreTip")} value={formatCents(totalCents(svcs))} />
      </ListCard>
      <label className="lbl" htmlFor="svc-add-q">{t("svcAdd")}</label>
      <input id="svc-add-q" className="inp" data-testid="svc-add-q" autoComplete="off"
        value={q} onChange={(e) => setQ(e.target.value)} />
      {found.length > 0 && <ListCard>
        {found.map((s) => <ListRow key={s.id} className="ad-svc" data-testid="svc-add" title={s.name} meta={`${s.code} · ${t("min", { n: s.minutes })}`}
          value={"+" + formatCents(s.cents)}
          onClick={() => { setSvcs((x) => [...x, { serviceId: s.id, name: s.name, minutes: s.minutes, cents: s.cents }]); setQ(""); }} />)}
      </ListCard>}
      <div className="cap">{t("svcEndNote", { min: totalMinutes(svcs) })}</div>
      <div className="ad-edit-acts">
        <Button variant="ghost" onClick={onDone}>{t("cancelEdit")}</Button>
        <Button variant="primary" disabled={!changed || !svcs.length} data-testid="svc-save" onClick={save}>{t("svcSave")}</Button>
      </div>
    </div>
  );
}
