"use client";
// Today checklist after the 3-step setup (onboarding part 3, board https://claude.ai/artifact/UCcwX3EEFogh32rWxEeUaj).
// One card: "n of 9 done" + a bar, ONE dark button for the next step, then a row per job that opens its real Settings
// page (one home per setting). Rows read the salon's real state (`setup_checks`), never a hand tick. Laws: Zeigarnik +
// goal-gradient (progress shows), one main button (P4), status = icon + word (never colour alone).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import StatusIcon from "@/components/StatusIcon";
import { rpc } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase/client";
import { savedPrinter } from "@/lib/print/bluetooth";
import { allDone, checklist, doneCount, nextStep, SAMPLE_FACTS, type CheckRow, type SetupFacts } from "@/lib/onboarding/checklist";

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
    case "device": return r.done ? t("deviceSub", { n: r.n ?? 0 }) : t("deviceNone");
    case "business": return r.done ? t("businessSub") : t("businessNone", { n: r.n ?? 0 });
    default: return r.done ? t(`${r.key}Sub`) : t(`${r.key}None`);
  }
}

export default function SetupChecklist({ salonId, facts, hideWhenDone, noNext }: { salonId?: string | null; facts?: SetupFacts; hideWhenDone?: boolean; noNext?: boolean }) {
  const t = useTranslations("checklist");
  const f = useSetupFacts(salonId, facts);
  const [printer, setPrinter] = useState(false);
  useEffect(() => { setPrinter(!!savedPrinter()); }, []);
  if (!f) return <section className="sc" aria-busy="true" />;
  const rows = checklist(f, printer);
  if (hideWhenDone && allDone(rows)) return null;
  const done = doneCount(rows);
  const next = nextStep(rows);
  return (
    <section className="sc" data-testid="setup-checklist">
      <div className="sc-head">
        <h2 className="h2">{t("title")}</h2>
        <span className="cap" data-testid="checklist-count">{t("count", { done, total: rows.length })}</span>
      </div>
      <div className="sc-bar" role="progressbar" aria-label={t("bar")} aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={done}>
        <span style={{ width: `${(done / rows.length) * 100}%` }} />
      </div>
      {next && !noNext && <Link className="btn primary sc-next" href={next.href} data-testid="checklist-next">{t(`go.${next.key}`)}</Link>}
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
