"use client";
// Owner: loyalty program (Loyalty board L1–L2 + L6 receipt preview). V1 = points or a punch card tied to the phone number.
// Packages, perks and referrals come later (shown as "later", not built).
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Banner, Button, SettingRow, SettingSection, Stepper, Switch } from "@/components/kit";
import SettingsShell, { SavedFlash, type SaveStatus } from "../SettingsShell";
import { rpc } from "@/lib/auth";
import { useDesk, type Desk } from "@/lib/desk";
import { formatCents } from "@/lib/money";
import { DEMO_RULE, demoRule, saveDemoRule, type LoyaltyRule } from "@/lib/loyalty/loyalty";

type Stats = LoyaltyRule & { members: number; ready: number; redeemed30: number };

export default function LoyaltySettings() {
  const t = useTranslations("loyaltyAdmin");
  // Inside the Settings window (Oliver, Nov 27: Settings never jumps to a full page). The window checks owner/manager.
  return <SettingsShell title={t("title")}>{() => <Loader />}</SettingsShell>;
}

function Loader() {
  const { desk, err } = useDesk();
  if (err) return <p className="hint err">{err}</p>;
  if (!desk) return <div aria-busy="true" />;
  return <Settings desk={desk} />;
}

function Settings({ desk }: { desk: Desk }) {
  const t = useTranslations("loyaltyAdmin");
  const demo = desk.mode === "demo";
  const [rule, setRule] = useState<LoyaltyRule | null>(null);
  const [stats, setStats] = useState<Omit<Stats, keyof LoyaltyRule> | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (demo) { setRule(demoRule()); setStats({ members: 212, ready: 18, redeemed30: 9 }); setSlug("demo"); return; }
    void rpc<Stats>("loyalty_settings_get", { p_salon: desk.salonId }).then((s) => {
      setRule({ on: s.on, kind: s.kind, pointsPerDollar: s.pointsPerDollar, rewardPoints: s.rewardPoints, rewardCents: s.rewardCents });
      setStats({ members: s.members, ready: s.ready, redeemed30: s.redeemed30 });
    }).catch((e) => setMsg((e as Error).message));
    void rpc<{ slug: string } | null>("booking_settings_get", { p_salon: desk.salonId }).then((b) => setSlug(b?.slug ?? null)).catch(() => {});
  }, [demo, desk.salonId]);

  // Saves the moment something changes (Dec 13, Settings rule R3); a failed save puts the old rule back.
  const [flash, setFlash] = useState<SaveStatus>("idle");
  const [copied, setCopied] = useState(false);
  const save = async (next: LoyaltyRule) => {
    const old = rule; setRule(next); setMsg("");
    try {
      if (demo) saveDemoRule(next); else await rpc("loyalty_settings_save", { p_salon: desk.salonId, p: next });
      setFlash("saved"); setTimeout(() => setFlash("idle"), 1600);
    } catch { setRule(old); setMsg(t("failed")); setFlash("error"); }
  };
  const $ = (c: number) => formatCents(c).replace(/\.00$/, "");
  const r = rule ?? DEMO_RULE;
  const pts = r.kind === "points";
  const link = typeof window !== "undefined" && slug ? `${window.location.origin}/c/${slug}` : "";
  if (!rule) return <div aria-busy="true">{msg && <Banner tone="bad">{msg}</Banner>}</div>;
  return (
    <div className="si-page" data-testid="loyalty">
      <SavedFlash status={flash} />
      {demo && <div className="demo">{t("demo")}</div>}
      {msg && <Banner tone="bad" onClose={() => setMsg("")}>{msg}</Banner>}
      <SettingSection title={t("program")} lead={t("programSub")}>
        <SettingRow label={t("program")}
          desc={stats ? <><span data-testid="ly-members">{stats.members}</span> {t("members")} · {stats.ready} {t("readyNow")} · {stats.redeemed30} {t("used30")}</> : undefined}
          control={<Switch label={t("program")} on={r.on} onChange={(v) => void save({ ...r, on: v })} />} />
      </SettingSection>

      <SettingSection title={t("how")}>
        {(["points", "visits"] as const).map((k) => (
          <SettingRow key={k} className="srow-pick" label={t(`kind_${k}`)} desc={t(`kind_${k}Sub`)}
            onClick={() => { if (r.kind !== k) void save({ ...r, kind: k, rewardPoints: k === "visits" ? 10 : 100 }); }}
            control={<button type="button" className="srow-radio" aria-pressed={r.kind === k} aria-label={t(`kind_${k}`)} data-testid={`ly-kind-${k}`}
              onClick={(e) => { e.stopPropagation(); if (r.kind !== k) void save({ ...r, kind: k, rewardPoints: k === "visits" ? 10 : 100 }); }} />} />
        ))}
        <SettingRow label={pts ? t("ruleNeedPts") : t("ruleNeedVisits")}
          control={<Stepper label={t("ruleNeedPts")} value={r.rewardPoints} step={pts ? 50 : 1} min={pts ? 50 : 2} max={pts ? 1000 : 20}
            format={(n) => (pts ? t("nPts", { n }) : t("nVisit", { n }))} onChange={(v) => void save({ ...r, rewardPoints: v })} />} />
        <SettingRow label={t("rewardOf")} desc={t("salonPays")}
          control={<Stepper label={t("rewardOf")} value={r.rewardCents} step={500} min={500} max={5000} format={$} onChange={(v) => void save({ ...r, rewardCents: v })} />} />
        <SettingRow label={t("never")} desc={<>{pts && <>{t("perDollar")} </>}{t("serviceOnly")} {t("askFirst")}</>} />
      </SettingSection>

      <SettingSection title={t("clientsSee")} lead={t("previewSub")}>
        <div className="bubble" style={{ marginTop: 8 }} data-testid="ly-preview">{t("preview", { salon: desk.salonName, n: pts ? 52 : 1, unit: pts ? t("ptsWord") : t("visitWord"), total: pts ? r.rewardPoints + 72 : r.rewardPoints, amt: $(r.rewardCents) })}</div>
        {link && <SettingRow label={t("clientPage")} desc={<><code className="ly-link" data-testid="ly-link">{link.replace(/^https?:\/\//, "")}</code><br />{t("clientPageSub")}</>}
          control={<Button size="sm" onClick={() => { void navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? t("copied") : t("copy")}</Button>} />}
        <SettingRow label={t("later")} desc={t("laterSub")} />
      </SettingSection>
    </div>
  );
}
