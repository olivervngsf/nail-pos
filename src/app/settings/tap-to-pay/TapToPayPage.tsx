"use client";
// Settings → Tap to Pay on iPhone (Apple's rules R4 + R5, docs/tap-to-pay-iphone-plan.md): the owner or a manager turns
// it on for THIS iPhone and accepts Apple's terms here, before any checkout; staff never see the terms. Shows whether it
// is on and ready. Outside the iPhone app it says how to get there.
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Banner, Button, SettingRow, SettingSection } from "@/components/kit";
import { inIosApp } from "@/lib/app/bridge";
import { canTapToPay, onTapWarm, showHowToTap, tapErrorKey, tapOnHere, tapWarmNow, resetTapForVideo, turnOffTap, turnOnTap, turnOnTapDemo, type TapCheck, type TapWarm } from "@/lib/app/reader";
import { HowToTapButton, HowToTapSteps } from "@/components/HowToTap";
import SettingsShell, { type Access } from "../SettingsShell";

export default function TapToPayPage() {
  const t = useTranslations("settings");
  return <SettingsShell title={t("nav.tapToPay")}>{(a) => <TapToPay a={a} />}</SettingsShell>;
}

function TapToPay({ a }: { a: Access }) {
  const t = useTranslations("settings.tapToPay");
  const tc = useTranslations("checkout");
  const [app, setApp] = useState<boolean | null>(null);
  const [check, setCheck] = useState<TapCheck | null>(null);
  const [on, setOn] = useState(false);
  const [warm, setWarm] = useState<TapWarm>({ state: "off" });
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    const ios = inIosApp();
    setApp(ios);
    setOn(tapOnHere());
    setWarm(tapWarmNow());
    const stop = onTapWarm(setWarm);
    if (ios) void canTapToPay().then(setCheck); else setCheck({ supported: false });
    return stop;
  }, []);

  const words = (e: unknown) => {
    const key = tapErrorKey((e as { code?: unknown }).code, typeof navigator === "undefined" || navigator.onLine);
    return key ? tc(key) : (e as Error).message;
  };
  const turnOn = async () => {
    setBusy(true); setErr(""); setText("");
    try {
      if (a.demo) turnOnTapDemo(); else await turnOnTap(a.salonId, setText);
      setOn(true);
      // Apple R8: right after turning on, show how the client taps (Apple's screens, else ours).
      if ((await showHowToTap()) === "own") setSteps(true);
    }
    catch (e) { if ((e as Error).message !== "canceled") setErr(words(e)); }
    setBusy(false); setText("");
  };
  const resetForVideo = async () => {
    if (!confirm(t("resetAsk"))) return;
    setBusy(true); setErr("");
    await resetTapForVideo();
    setOn(false); setBusy(false);
  };
  const turnOff = async () => {
    if (!confirm(t("offAsk"))) return;
    setBusy(true); setErr("");
    await turnOffTap();
    setOn(false); setBusy(false);
  };

  if (app === null) return <p className="cap" role="status">{t("loading")}</p>;
  const ready = on && warm.state === "ready";
  return (
    <div className="si-page" data-testid="settings-tap">
      {app && a.demo && <div className="demo">{t("demo")}</div>}
      {err && <Banner tone="bad" onClose={() => setErr("")}><span data-testid="tap-error">{err} {/Stripe/.test(err) && <Link href="/settings/payments">{t("toPayments")}</Link>}</span></Banner>}
      {app && check && !check.supported && <Banner tone="info" id="tap-unsupported" keep="device" data-testid="tap-unsupported">{tc("tapErr.unsupported")}</Banner>}
      <SettingSection title={tc("tapTitleIphone")} lead={t("what")}>
        {!app && <SettingRow data-testid="tap-not-app" label={t("notAppTitle")} desc={<>{t("n1")} {t("n2")} {t("n3")}</>} />}
        {app && check?.supported && (
          <SettingRow
            label={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- Apple's own symbol, handed over by the app */}
              {check.icon && <img src={check.icon} alt="" width={24} height={24} />}{tc("tapTitleIphone")}</span>}
            desc={on ? t("onWhy") : <>{t("offWhy")} {t("s1")} {t("s2")} {t("s3")}{busy && text && <span aria-live="polite"> · {text}</span>}</>}
            value={<span className={`pill ${on ? "ok" : ""}`} data-testid="tap-state">{on && <span className="pill-ic" aria-hidden>✓</span>}{!on ? t("stateOff") : ready ? t("stateReady") : warm.state === "warming" ? t("stateWarming") : t("stateOn")}</span>}
            control={on
              ? <><HowToTapButton size="sm" /><Button size="sm" data-testid="tap-turn-off" disabled={busy} onClick={() => void turnOff()}>{t("turnOff")}</Button></>
              : <Button size="sm" data-testid="tap-turn-on" disabled={busy} onClick={() => void turnOn()}>{busy ? t("turningOn") : t("turnOn")}</Button>} />
        )}
        {app && check?.supported && <SettingRow label={t("reset")} desc={t("resetWhy")}
          control={<Button size="sm" data-testid="tap-reset-video" disabled={busy} onClick={() => void resetForVideo()}>{t("reset")}</Button>} />}
        <SettingRow label={t("feeTitle")} desc={t("fee")} />
      </SettingSection>
      {steps && <HowToTapSteps onClose={() => setSteps(false)} />}
    </div>
  );
}
