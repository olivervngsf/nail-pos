"use client";
// Settings → Booking reminders: when clients get reminded (owner/manager). Confirmation always goes right after
// booking; reminders 1 and 2 at the hours picked here; a test mode sends the 2nd one 3 minutes after booking (24h).
// Saved on the salon (reminder_settings_save); the database applies it to every reminder it queues.
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Banner, Segmented, SettingRow, SettingSection, Switch } from "@/components/kit";
import { useLang } from "@/components/AppProviders";
import { rpc } from "@/lib/auth";
import { DEFAULT_PREFS, FIRST_HOURS, SECOND_HOURS, hoursLabel, plan, testOn, type ReminderPrefs } from "@/lib/booking/reminderPrefs";
import SettingsShell, { SavedFlash, useInstantSave, type Access } from "../SettingsShell";

export default function RemindersPage() {
  const t = useTranslations("settings");
  return <SettingsShell title={t("nav.reminders")}>{(a) => <Form a={a} />}</SettingsShell>;
}

type Draft = { first: number; second: number; test: boolean; testUntil: string | null };
function Form({ a }: { a: Access }) {
  const { lang } = useLang();
  const T = (en: string, vi: string) => (lang === "vi" ? vi : en);
  const [ready, setReady] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [needSecond, setNeedSecond] = useState(false);
  const fromPrefs = (x: ReminderPrefs): Draft => ({ first: x.first, second: x.second, test: testOn(x), testUntil: x.testUntil ?? null });
  // Saves the moment a choice changes (Dec 13, Settings rule R3).
  const s = useInstantSave<Draft>(fromPrefs(DEFAULT_PREFS), async (d) => {
    const until = d.test ? (d.testUntil && new Date(d.testUntil) > new Date() ? d.testUntil : new Date(Date.now() + 864e5).toISOString()) : null;
    if (a.demo) return { ...d, testUntil: until };
    return fromPrefs(await rpc<ReminderPrefs>("reminder_settings_save", { p_salon: a.salonId, p: { first: d.first, second: d.second, test: d.test } }));
  });

  useEffect(() => {
    if (a.demo) { s.load(fromPrefs(DEFAULT_PREFS)); setReady(true); return; }
    void rpc<ReminderPrefs>("reminder_settings_get", { p_salon: a.salonId }).then((x) => { s.load(fromPrefs(x)); setReady(true); }).catch((e: Error) => setLoadErr(e.message));
  }, [a.demo, a.salonId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <div className="card pad" aria-busy="true">{loadErr || T("Loading…", "Đang tải…")}</div>;
  const d = s.value;
  const lg = lang === "vi" ? "vi" : "en";
  const prefs: ReminderPrefs = { first: d.first, second: d.second, testUntil: d.test ? (d.testUntil ?? new Date(Date.now() + 864e5).toISOString()) : null };
  const onUntil = d.test && d.testUntil ? new Date(d.testUntil).toLocaleString(lg === "vi" ? "vi-VN" : "en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "";
  const setTest = (v: boolean) => {
    if (v && d.second === 0) { setNeedSecond(true); return; }
    setNeedSecond(false); s.change((x) => ({ ...x, test: v }));
  };
  const setSecond = (n: number) => { if (n === 0 && d.test) { setNeedSecond(true); return; } setNeedSecond(false); s.change((x) => ({ ...x, second: n })); };

  return (
    <div className="si-page" data-testid="reminders">
      <SavedFlash status={s.status} />
      {a.demo && <div className="demo">{T("Test version: saved on this device only, nothing is sent.", "Bản thử: chỉ lưu trên máy này, không gửi gì.")}</div>}
      <p className="sset-lead" data-testid="rem-plan">{plan(prefs, lg)}</p>
      {(s.err || loadErr) && <Banner tone="bad" onClose={() => { s.clearErr(); setLoadErr(""); }}>{s.err || loadErr}</Banner>}

      <SettingSection title={T("When clients get reminded", "Khi nào khách được nhắc")}
        lead={T("The confirmation always goes right after booking. Nothing goes out 9 PM – 8 AM: reminders wait until morning.", "Tin xác nhận luôn gửi ngay sau khi đặt. Không gửi từ 9 giờ tối đến 8 giờ sáng: nhắc lịch đợi đến sáng.")}>
        <SettingRow wrap label={T("1st reminder", "Nhắc lần 1")} desc={T("Hours before the booking · usually the day before", "Số giờ trước lịch hẹn · thường là hôm trước")}
          control={<Segmented label={T("1st reminder", "Nhắc lần 1")} value={String(d.first)} onChange={(v) => s.change((x) => ({ ...x, first: +v }))}
            options={FIRST_HOURS.map((h) => ({ value: String(h), label: h ? `${h}h` : hoursLabel(0, lg) }))} />} />
        <SettingRow wrap label={T("2nd reminder", "Nhắc lần 2")} desc={T("Hours before the booking · a nudge on the day", "Số giờ trước lịch hẹn · nhắc lại trong ngày")}
          control={<Segmented label={T("2nd reminder", "Nhắc lần 2")} value={String(d.second)} onChange={(v) => setSecond(+v)}
            options={SECOND_HOURS.map((h) => ({ value: String(h), label: h ? `${h}h` : hoursLabel(0, lg) }))} />} />
        <SettingRow label={T("Booked too late?", "Đặt quá sát giờ?")} desc={T("A reminder whose time has passed is skipped. Changes apply to new and moved bookings.", "Lần nhắc đã quá giờ thì bỏ qua. Thay đổi áp dụng cho lịch mới và lịch được dời.")} />
      </SettingSection>

      <SettingSection title={T("How it goes out", "Gửi bằng cách nào")}>
        <SettingRow label={T("Email", "Email")} desc={T("Sends now", "Đang gửi")} value={T("On", "Bật")} />
        <SettingRow label={T("Text", "Tin nhắn")} desc={T("Starts once your salon's texting number is on", "Bắt đầu khi số nhắn tin của tiệm được bật")} value={T("Waiting", "Đang chờ")} />
        <SettingRow label={T("See every send", "Xem mọi lần gửi")} desc={T("Texting → Messages", "Tin nhắn → Tin đã gửi")} href="/settings/texting" />
      </SettingSection>

      <SettingSection title={T("Try it yourself", "Tự thử")}>
        <SettingRow label={T("Test reminders", "Thử nhắc lịch")}
          desc={<>{T("2nd reminder goes 3 minutes after booking. Turns off by itself after 24h.", "Nhắc lần 2 gửi 3 phút sau khi đặt. Tự tắt sau 24h.")}{onUntil && <> {T("On until", "Bật đến")} {onUntil}.</>}</>}
          control={<Switch label={T("Test reminders", "Thử nhắc lịch")} on={d.test} onChange={setTest} />} />
      </SettingSection>
      {needSecond && <Banner tone="warn" onClose={() => setNeedSecond(false)}>{T("Pick a 2nd reminder time so the test has something to send.", "Chọn giờ nhắc lần 2 để có tin thử.")}</Banner>}
    </div>
  );
}
