"use client";
// Settings → Clock-in (Nov 19): stop clock-ins from home. Salon devices always work (face + PIN). The owner/manager picks
// how staff phones may clock in: not at all, by scanning the QR on the time clock, on the salon Wi-Fi, or either.
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Banner, Button, Dialog, Field, SettingRow, SettingSection } from "@/components/kit";
import { useLang } from "@/components/AppProviders";
import { rpc } from "@/lib/auth";
import { PHONE_RULES, RULE_TEXT, WIFI_NOTE, allowsWifi, saveSalonWifi, type PhoneRule } from "@/lib/clockrule";
import SettingsShell, { SavedFlash, type Access, type SaveStatus } from "../SettingsShell";

type Wifi = { id: string; label: string; added_at: string };

export default function ClockInRules() {
  const t = useTranslations("settings");
  return <SettingsShell title={t("nav.clockIn")}>{(a) => <Rules a={a} />}</SettingsShell>;
}

function Rules({ a }: { a: Access }) {
  const { lang } = useLang();
  const vi = lang === "vi";
  const L = (en: string, v: string) => (vi ? v : en);
  const [rule, setRule] = useState<PhoneRule>("off");
  const [wifi, setWifi] = useState<Wifi[]>([]);
  const [label, setLabel] = useState("Salon Wi-Fi");
  const [err, setErr] = useState("");
  const [adding, setAdding] = useState(false);
  const [flash, setFlash] = useState<SaveStatus>("idle");
  const say = () => { setFlash("saved"); setTimeout(() => setFlash("idle"), 1600); };

  useEffect(() => {
    if (a.demo) return;
    void rpc<{ phone: PhoneRule; wifi: Wifi[] | null }>("clock_rules_get", { p_salon: a.salonId })
      .then((r) => { if (r) { setRule(r.phone); setWifi(r.wifi ?? []); } }).catch((e: Error) => setErr(e.message));
  }, [a.demo, a.salonId]);

  const pick = async (p: PhoneRule) => {
    setErr(""); const old = rule; setRule(p);
    try {
      if (!a.demo) { const r = await rpc<{ phone: PhoneRule; wifi: Wifi[] }>("clock_rules_save", { p_salon: a.salonId, p_phone: p }); setRule(r.phone); setWifi(r.wifi ?? []); }
      say();
    } catch (e) { setRule(old); setErr((e as Error).message); }
  };
  const addWifi = async () => {
    setErr("");
    try {
      if (a.demo) { setWifi((w) => [...w, { id: String(Date.now()), label, added_at: new Date().toISOString() }]); }
      else { const r = await saveSalonWifi(a.salonId, label); setWifi(r.wifi ?? []); }
      say();
    } catch (e) { setErr((e as Error).message); }
  };
  const removeWifi = async (id: string) => {
    try { if (!a.demo) await rpc("clock_wifi_remove", { p_salon: a.salonId, p_id: id }); setWifi((w) => w.filter((x) => x.id !== id)); }
    catch (e) { setErr((e as Error).message); }
  };

  return (
    <div className="si-page" data-testid="clock-in-rules">
      <SavedFlash status={flash} />
      <p className="sset-lead">{L(
        "No clock-ins from home. The salon's own devices (time clock tablet, front desk) always work with face + PIN. Here you choose if and how staff may clock in on their own phone.",
        "Không chấm công ở nhà. Máy của tiệm (máy chấm công, quầy) luôn chấm được bằng mặt + PIN. Ở đây bạn chọn thợ có được chấm công bằng điện thoại riêng không, và bằng cách nào.")}</p>
      {err && <Banner tone="bad" onClose={() => setErr("")}>{err}</Banner>}

      <SettingSection title={L("Staff phones", "Điện thoại của thợ")}>
        {PHONE_RULES.map((p) => {
          const [title, note] = RULE_TEXT[p][vi ? "vi" : "en"];
          return (
            <SettingRow key={p} className="srow-pick" onClick={() => void pick(p)}
              label={<>{title}{p === "off" ? ` · ${L("safest", "an toàn nhất")}` : p === "qr" ? ` · ${L("works on every phone", "điện thoại nào cũng được")}` : ""}</>} desc={note}
              control={<button type="button" className="srow-radio" aria-pressed={rule === p} aria-label={title} data-testid={`rule-${p}`} onClick={(e) => { e.stopPropagation(); void pick(p); }} />} />
          );
        })}
      </SettingSection>

      {allowsWifi(rule) && (
        <SettingSection title={L("Salon Wi-Fi", "Wi-Fi của tiệm")} lead={vi ? WIFI_NOTE.vi : WIFI_NOTE.en}>
          {wifi.map((w) => (
            <SettingRow key={w.id} label={w.label} desc={`${L("Saved", "Đã lưu")} ${new Date(w.added_at).toLocaleDateString()}`}
              control={<Button size="sm" onClick={() => void removeWifi(w.id)}>{L("Remove", "Xoá")}</Button>} />
          ))}
          <SettingRow label={L("Add this Wi-Fi", "Thêm Wi-Fi này")}
            desc={wifi.length ? L("Do this while this device is on the salon Wi-Fi. It saves the salon's internet address, not the password.", "Làm khi máy đang dùng Wi-Fi tiệm. Chỉ lưu địa chỉ internet của tiệm, không lưu mật khẩu.")
              : L("No salon Wi-Fi saved yet. Do this while this device is on the salon Wi-Fi (e.g. the front desk computer). It saves the salon's internet address, not the password.",
                "Chưa lưu Wi-Fi tiệm. Làm khi máy đang dùng Wi-Fi tiệm (ví dụ máy tính ở quầy). Chỉ lưu địa chỉ internet của tiệm, không lưu mật khẩu.")}
            control={<Button size="sm" data-testid="save-wifi" onClick={() => setAdding(true)}>{L("Add", "Thêm")}</Button>} />
        </SettingSection>
      )}

      <SettingSection title={L("Always", "Luôn luôn")}>
        <SettingRow label={L("Every clock-in is saved", "Mỗi lần chấm công được lưu")} desc={L("With where it came from: salon device, QR or Wi-Fi.", "Kèm từ đâu: máy tiệm, QR hay Wi-Fi.")} />
        <SettingRow label={L("Refused tries are logged", "Lần bị từ chối được ghi lại")} desc={L("See them in Settings → Activity log.", "Xem ở Cài đặt → Nhật ký hoạt động.")} />
        <SettingRow label={L("Forgot to clock in?", "Quên chấm công?")} desc={L("A manager fixes it in the Timesheet, and the fix is logged.", "Quản lý sửa trong Bảng giờ làm, có ghi lại.")} />
      </SettingSection>
      {adding && (
        <Dialog title={L("Save this Wi-Fi", "Lưu Wi-Fi này")} onClose={() => setAdding(false)} testId="wifi-dialog"
          help={L("This device must be on the salon Wi-Fi right now.", "Máy này phải đang dùng Wi-Fi của tiệm.")}
          footer={<Button variant="primary" block data-testid="wifi-save" disabled={!label.trim()} onClick={() => void addWifi().then(() => setAdding(false))}>{L("Save this Wi-Fi", "Lưu Wi-Fi này")}</Button>}>
          <Field id="wifi-name" label={L("Name", "Tên")} value={label} onChange={(e) => setLabel(e.target.value)} />
        </Dialog>
      )}
    </div>
  );
}
