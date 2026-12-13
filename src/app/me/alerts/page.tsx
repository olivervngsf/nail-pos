"use client";
// Settings → Me → My alerts (Dec 13): each person picks their own check-in alerts on top of what the salon set for
// their role: my client checked in, any client checked in, sound, buzz, alerts while the app is in the background.
// Texting = shown, not on yet (the owner decides; it costs the salon). Saves the moment a switch moves (rule R3).
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Banner, SettingRow, SettingSection, Switch } from "@/components/kit";
import { SMS_ON, rpc, type Role } from "@/lib/auth";
import { useMe } from "@/lib/me";
import { demoCheckin, demoPrefs, ding, forRole, saveDemoPrefs, type AlertPrefs } from "@/lib/checkinAlerts";
import { SavedFlash, useInstantSave } from "../../settings/SettingsShell";
import MeSub from "../MeSub";

type Got = { role: Role; mine: Partial<AlertPrefs>; salon: AlertPrefs; sms: "off" | "want" };

export default function Page() {
  const t = useTranslations("checkin");
  return <MeSub title={t("myTitle")}><Form /></MeSub>;
}

function Form() {
  const t = useTranslations("checkin");
  const tr = useTranslations("account.role");
  const { me } = useMe();
  const [got, setGot] = useState<Got | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [perm, setPerm] = useState<NotificationPermission | "none">("none");
  const st = useInstantSave<Partial<AlertPrefs>>({}, async (next) => {
    if (!SMS_ON) { saveDemoPrefs(next); return; }
    await rpc("my_alert_prefs_save", { p_salon: me!.salonId, p_prefs: next });
  });
  useEffect(() => { setPerm(typeof Notification === "undefined" ? "none" : Notification.permission); }, []);
  useEffect(() => {
    if (!me) return;
    if (!SMS_ON) {
      const role: Role = "tech"; // the test copy's alerts are Kim's (tech app)
      const g: Got = { role, mine: demoPrefs(), salon: { sound: true, buzz: true, ...forRole(demoCheckin(), role) }, sms: demoCheckin().sms };
      setGot(g); st.load(g.mine); return;
    }
    void rpc<Got>("my_alert_prefs_get", { p_salon: me.salonId }).then((g) => { setGot(g); st.load(g.mine ?? {}); }).catch((e: Error) => setLoadErr(e.message));
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!got) return <div className="card pad" aria-busy="true">{loadErr || t("loading")}</div>;
  const v: AlertPrefs = { ...got.salon, ...st.value };
  const set = (k: keyof AlertPrefs, on: boolean) => st.change((x) => ({ ...x, [k]: on }));
  const salonWord = (k: "mine" | "any") => t("salonSays", { role: tr(got.role), on: got.salon[k] ? t("on") : t("off") });
  const ask = async () => { if (typeof Notification === "undefined") return; setPerm(await Notification.requestPermission()); };

  return (
    <div className="si-page" data-testid="my-alerts">
      <SavedFlash status={st.status} />
      {!SMS_ON && <div className="demo">{t("demoMine")}</div>}
      {st.err && <Banner tone="bad" onClose={st.clearErr}>{st.err}</Banner>}

      <SettingSection title={t("secCheckin")} lead={t("secCheckinLead")}>
        <SettingRow data-testid="my-mine" label={t("mine")} desc={salonWord("mine")}
          control={<Switch label={t("mine")} on={v.mine} onChange={(x) => set("mine", x)} />} />
        <SettingRow data-testid="my-any" label={t("any")} desc={salonWord("any")}
          control={<Switch label={t("any")} on={v.any} onChange={(x) => set("any", x)} />} />
      </SettingSection>

      <SettingSection title={t("secHow")}>
        <SettingRow label={t("sound")} desc={t("soundSub")}
          control={<span className="ci-acts"><button type="button" className="btn sm" onClick={ding}>{t("try")}</button>
            <Switch label={t("sound")} on={v.sound} onChange={(x) => set("sound", x)} /></span>} />
        <SettingRow label={t("buzz")} desc={t("buzzSub")} control={<Switch label={t("buzz")} on={v.buzz} onChange={(x) => set("buzz", x)} />} />
        <SettingRow label={t("background")} desc={perm === "granted" ? t("bgOn") : perm === "denied" ? t("bgDenied") : perm === "none" ? t("bgNone") : t("bgSub")}
          control={perm === "default" ? <button type="button" className="btn sm" onClick={() => void ask()} data-testid="bg-allow">{t("bgAllow")}</button>
            : <span className="srow-soon">{perm === "granted" ? t("on") : t("off")}</span>} />
      </SettingSection>

      <SettingSection title={t("secText")}>
        <SettingRow off data-testid="my-text" label={<>{t("textMe")}<span className="srow-soon">{t("later")}</span></>}
          desc={got.sms === "want" ? t("textMeWant") : t("textMeSub")} />
      </SettingSection>
    </div>
  );
}
