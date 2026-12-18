"use client";
// Today checklist after the 3-step setup (onboarding part 3, board https://claude.ai/artifact/UCcwX3EEFogh32rWxEeUaj).
// One card: "n of 10 done" + a bar, ONE dark button for the next step, then a row per job that opens its real Settings
// page (one home per setting). Rows read the salon's real state (`setup_checks`), never a hand tick. Laws: Zeigarnik +
// goal-gradient (progress shows), one main button (P4), status = icon + word (never colour alone).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import StatusIcon from "@/components/StatusIcon";
import { rpc } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase/client";
import { savedPrinter } from "@/lib/print/bluetooth";
import { allDone, checklist, doneCount, nextStep, SAMPLE_FACTS, showOpenCard, type CheckRow, type SetupFacts } from "@/lib/onboarding/checklist";
import { practiceDoneHere } from "@/lib/checkout/store";

const KEY = (salon: string) => `nailpos.setupChecks.${salon}`;

/** `salonId` = read the live salon (cached on the device for offline); `facts` = what the screen already knows. */
export function useSetupFacts(salonId?: string | null, facts?: SetupFacts): SetupFacts | null {
  const [f, setF] = useState<SetupFacts | null>(facts ?? null);
  useEffect(() => {
    if (!salonId || !getSupabase()) { setF(facts ?? SAMPLE_FACTS); return; }
    try { const c = localStorage.getItem(KEY(salonId)); if (c) setF(JSON.parse(c)); } catch { /* */ }
    let on = true;
    rpc<SetupFacts>("setup_checks", { p_salon: salonId })
      .then((r) => { if (!on || !r) return; setF(r); try { localStorage.setItem(KEY(salonId), JSON.stringify(r)); } catch { /* */ } })
      .catch(() => { /* offline or not owner/manager: keep the device copy */ });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- facts is a starting value only
  }, [salonId]);
  return f;
}

function sub(t: ReturnType<typeof useTranslations>, r: CheckRow) {
  switch (r.key) {
    case "salon": return r.done ? t("salonSub", { n: r.n ?? 0 }) : t("salonNone");
    case "team": return r.of ? t("teamSub", { n: r.n ?? 0, of: r.of }) : t("teamNone");
    case "payments": return r.done ? t("paymentsSub") : r.tone === "watch" ? t("paymentsWatch") : t("paymentsNone");
    case "clients": return r.done ? t("clientsSub", { n: r.n ?? 0 }) : t("clientsNone");
    case "device": return r.done ? t("deviceSub", { n: r.n ?? 0 }) : t("deviceNone");
    case "business": return r.done ? t("businessSub") : t("businessNone", { n: r.n ?? 0 });
    default: return r.done ? t(`${r.key}Sub`) : t(`${r.key}None`);
  }
}

export default function SetupChecklist({ salonId, salonName, facts, hideWhenDone, noNext }: { salonId?: string | null; salonName?: string; facts?: SetupFacts; hideWhenDone?: boolean; noNext?: boolean }) {
  const t = useTranslations("checklist");
  const raw = useSetupFacts(salonId, facts);
  const [printer, setPrinter] = useState(false);
  const [practiced, setPracticed] = useState(false); // done on this device, server not told yet (offline)
  useEffect(() => { setPrinter(!!savedPrinter()); setPracticed(practiceDoneHere(salonId ?? "demo")); }, [salonId]);
  if (!raw) return <section className="sc" aria-busy="true" />;
  const f = practiced ? { ...raw, practiceDone: true } : raw;
  const rows = checklist(f, printer);
  if (hideWhenDone && allDone(rows)) return null;
  const done = doneCount(rows);
  const next = nextStep(rows);
  // "You're open" (peak-end, the plan's one warm card): setup done, nothing sold yet → try a $1 cash ticket.
  // While it shows it owns the one dark button (P4); the checklist's next step turns plain.
  const open = !!salonName && !noNext && showOpenCard(f);
  return (
    <section className="sc" data-testid="setup-checklist">
      {open && <div className="card lux sc-open" data-testid="open-card">
        <h2 className="h2">{t("openTitle", { salon: salonName })}</h2>
        <p>{t("openSub")}</p>
        <Link className="btn primary" href="/checkout?practice=1&from=%2Ftoday" data-testid="practice-start">{t("openGo")}</Link>
      </div>}
      <div className="sc-head">
        <h2 className="h2">{t("title")}</h2>
        <span className="cap" data-testid="checklist-count">{t("count", { done, total: rows.length })}</span>
      </div>
      <div className="sc-bar" role="progressbar" aria-label={t("bar")} aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={done}>
        <span style={{ width: `${(done / rows.length) * 100}%` }} />
      </div>
      {next && !noNext && <Link className={`btn ${open ? "" : "primary "}sc-next`} href={next.href} data-testid="checklist-next">{t(`go.${next.key}`)}</Link>}
      <div className="group">
        {rows.map((r) => (
          <Link key={r.key} className={`row m sc-row${r.done ? " is-done" : ""}`} href={r.href} data-testid={`check-${r.key}`} data-done={r.done ? "1" : "0"}>
            <StatusIcon tone={r.tone} />
            <span className="g"><b>{t(r.key)}</b>
              <span className="cap">{sub(t, r)}</span></span>
            <span className="cap" aria-hidden>›</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
