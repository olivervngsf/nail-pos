"use client";
// Settings → Support (Founder Admin A2/A4, issue #21): the owner lets the PolishOS team (Oliver, Elang) into the salon for
// 24 hours, sees it's on + time left, ends it any time, and sees every step support took (what + when).
// Server: support_grant / support_end / support_status (migration 20261220000001_support_access). Only the owner can turn it on.
import { useCallback, useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Banner, Button, Dialog, Field, SettingRow, SettingSection } from "@/components/kit";
import { rpc } from "@/lib/auth";
import SettingsShell, { type Access } from "../SettingsShell";

type Status = {
  on: boolean; until: string | null; since: string | null; reason: string | null; grantedBy: string | null;
  log: { at: string; action: string; what: string | null }[];
  past: { from: string; to: string; ended: "early" | "timed_out" }[];
};
const OFF: Status = { on: false, until: null, since: null, reason: null, grantedBy: null, log: [], past: [] };

export default function SupportPage() {
  const t = useTranslations("settings");
  return <SettingsShell title={t("nav.support")}>{(a) => <Support a={a} />}</SettingsShell>;
}

function Support({ a }: { a: Access }) {
  const t = useTranslations("settings.support");
  const f = useFormatter();
  const [s, setS] = useState<Status | null>(null);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [asking, setAsking] = useState(false);
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    if (a.demo) { setS((cur) => cur ?? OFF); return; }
    try { setS(await rpc<Status>("support_status", { p_salon: a.salonId })); } catch (e) { setErr((e as Error).message); }
  }, [a.demo, a.salonId]);
  useEffect(() => { void load(); }, [load]);
  // time left counts down; when it runs out the window is closed by the server too
  useEffect(() => { const h = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(h); }, []);

  const turnOn = async () => {
    setErr(""); setBusy(true);
    try {
      if (a.demo) {
        const now = new Date();
        setS({ ...OFF, on: true, since: now.toISOString(), until: new Date(now.getTime() + 864e5).toISOString(), reason: why, grantedBy: "Mai Nguyen",
          log: [{ at: now.toISOString(), action: "support.on", what: null }] });
      } else { await rpc("support_grant", { p_salon: a.salonId, p_reason: why }); await load(); }
      setWhy("");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const end = async () => {
    setErr(""); setBusy(true);
    try {
      if (a.demo && s) setS({ ...s, on: false, until: null, log: [{ at: new Date().toISOString(), action: "support.off", what: null }, ...s.log] });
      else { await rpc("support_end", { p_salon: a.salonId }); await load(); }
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  if (!s) return err ? <Banner tone="bad">{err}</Banner> : null;
  const live = s.on && !!s.until && new Date(s.until).getTime() > Date.now();
  const left = live ? Math.max(0, new Date(s.until!).getTime() - Date.now()) : 0;
  const hours = Math.floor(left / 36e5), mins = Math.floor((left % 36e5) / 6e4);
  const when = (iso: string) => f.dateTime(new Date(iso), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const label = (x: Status["log"][number]) => x.action === "support.on" ? t("logOn") : x.action === "support.off" ? t("logOff")
    : x.action === "support.change" ? t("logChange", { what: x.what ?? "" }) : x.action;

  return (
    <div className="si-page" data-testid="support-page">
      {a.demo && <div className="demo">{t("demo")}</div>}
      {err && <Banner tone="bad" onClose={() => setErr("")}>{err}</Banner>}
      <SettingSection title={t("title")} lead={t("what")}>
        <SettingRow label={t("title")}
          desc={live ? <span data-testid="support-on">{t("onFor", { h: hours, m: mins, until: when(s.until!) })}{s.reason ? ` · ${s.reason}` : ""}</span> : !a.owner ? t("ownerOnly") : undefined}
          value={live ? t("on") : t("off")}
          control={live ? <Button size="sm" onClick={() => void end()} disabled={busy} data-testid="support-end">{t("endNow")}</Button>
            : a.owner ? <Button size="sm" onClick={() => setAsking(true)} disabled={busy} data-testid="support-open">{t("turnOn")}</Button> : undefined} />
      </SettingSection>

      <SettingSection title={t("rules")}>
        {(["rule1", "rule2", "rule3", "rule4"] as const).map((k) => <SettingRow key={k} label={t(k)} />)}
      </SettingSection>

      <SettingSection title={t("log")} lead={s.past.length ? t("past", { n: s.past.length }) : undefined}>
        <div data-testid="support-log">
          {s.log.map((x, i) => <SettingRow key={i} label={label(x)} value={when(x.at)} />)}
          {!s.log.length && <SettingRow label={t("noLog")} />}
        </div>
      </SettingSection>
      {asking && (
        <Dialog title={t("turnOn")} onClose={() => setAsking(false)} help={t("what")}
          footer={<Button variant="primary" block disabled={busy} data-testid="support-on-btn" onClick={() => void turnOn().then(() => setAsking(false))}>{t("turnOn")}</Button>}>
          <Field id="support-why" label={t("why")} placeholder={t("whyHint")} value={why} onChange={(e) => setWhy(e.target.value)} />
        </Dialog>
      )}
    </div>
  );
}
