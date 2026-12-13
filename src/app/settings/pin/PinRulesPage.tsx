"use client";
// Settings → PIN rules (board 5.3). Owner changes; manager reads. 6 or 10 digits, wrong-PIN lock, auto-lock, when a PIN is asked.
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Banner, Chip, SettingRow, SettingSection, Switch } from "@/components/kit";
import { rpc } from "@/lib/auth";
import { cachedRules, saveRules, type PinRules } from "@/lib/pin";
import SettingsShell, { SavedFlash, useInstantSave, type Access } from "../SettingsShell";

export default function PinRulesPage() {
  const t = useTranslations("settings");
  return <SettingsShell title={t("nav.pinRules")}>{(a) => <Rules a={a} />}</SettingsShell>;
}

function Rules({ a }: { a: Access }) {
  const t = useTranslations("settings.pin");
  // Saves the moment a choice changes (Dec 13, Settings rule R3).
  const s = useInstantSave<PinRules>(cachedRules(a.salonId), async (next) => {
    const v = a.demo ? next : await rpc<PinRules>("set_pin_rules", { p_salon: a.salonId, p: next });
    saveRules(a.salonId, v);
    return v;
  });
  const [loadErr, setLoadErr] = useState("");
  useEffect(() => {
    if (a.demo) return;
    void rpc<PinRules>("pin_rules", { p_salon: a.salonId }).then((v) => { s.load(v); saveRules(a.salonId, v); }).catch((e: Error) => setLoadErr(e.message));
  }, [a.demo, a.salonId]); // eslint-disable-line react-hooks/exhaustive-deps

  const r = s.value;
  const change = (p: Partial<PinRules>) => { if (a.owner) s.change((x) => ({ ...x, ...p })); };
  const dis = !a.owner;
  const chips = <N extends number>(list: readonly N[], on: N, key: keyof PinRules, label: (n: N) => string, test?: string) => (
    <span className="set-chips">{list.map((n) => <Chip key={n} disabled={dis} on={on === n} data-testid={test ? `${test}-${n}` : undefined} onClick={() => change({ [key]: n } as Partial<PinRules>)}>{label(n)}</Chip>)}</span>
  );

  return (
    <div className="si-page" data-testid="pin-rules">
      <SavedFlash status={s.status} />
      {!a.owner && <Banner tone="info">{t("ownerOnly")}</Banner>}
      {(s.err || loadErr) && <Banner tone="bad" onClose={() => { s.clearErr(); setLoadErr(""); }}>{s.err || loadErr}</Banner>}
      <SettingSection title={t("length")} lead={t("changeNote", { n: r.length })}>
        {([6, 10] as const).map((n) => (
          <SettingRow key={n} label={<>{t(`len${n}`)}{n === 6 && <span className="tag jade" style={{ marginLeft: 8 }}>{t("recommended")}</span>}</>} desc={t(`len${n}Note`)}
            control={<Chip on={r.length === n} disabled={dis} data-testid={`len-${n}`} onClick={() => change({ length: n })}>{r.length === n ? t("inUse") : t("use")}</Chip>} />
        ))}
      </SettingSection>

      <SettingSection title={t("wrong")}>
        <SettingRow wrap label={t("lockAfter")} control={chips([3, 5, 10] as const, r.lock_after as 3 | 5 | 10, "lock_after", (n) => String(n))} />
        <SettingRow wrap label={t("wait")} control={chips([1, 5] as const, r.lock_minutes as 1 | 5, "lock_minutes", (n) => t("min", { n }))} />
        <SettingRow label={t("textOwner")} desc={t("textOwnerNote")} control={<Switch label={t("textOwner")} on={r.text_owner} onChange={(v) => change({ text_owner: v })} />} />
      </SettingSection>

      <SettingSection title={t("autoLock")}>
        <SettingRow wrap label={t("idle")} control={chips([1, 2, 5, 10] as const, r.idle_minutes as 1 | 2 | 5 | 10, "idle_minutes", (n) => t("min", { n }))} />
      </SettingSection>

      <SettingSection title={t("askWhen")} lead={t("forgot")}>
        {(["unlock", "clock", "paysheet"] as const).map((k) => <SettingRow key={k} label={t(`always.${k}`)} value={t("alwaysOn")} />)}
        {(["ask_discount", "ask_refund", "ask_void", "ask_no_sale"] as const).map((k) => (
          <SettingRow key={k} label={t(k)} control={<Switch label={t(k)} on={r[k]} onChange={(v) => change({ [k]: v } as Partial<PinRules>)} />} />
        ))}
        {(["settings", "close"] as const).map((k) => <SettingRow key={k} label={t(`admin.${k}`)} value={t("adminOnly")} />)}
      </SettingSection>
    </div>
  );
}
