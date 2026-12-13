"use client";
// Settings → Call + text clients (Oliver, Nov 26): only the owner sees a client's full phone. The owner picks which
// other roles get a Call and a Text button on a booking (they dial / text without seeing the number). Owner saves,
// manager reads. Saved on the salon (contact_settings_save); every tap is logged in the Activity log.
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Banner, SettingRow, SettingSection, Switch } from "@/components/kit";
import { useLang } from "@/components/AppProviders";
import { rpc, type Role } from "@/lib/auth";
import { DEFAULT_CONTACT, OTHER_ROLES, rememberContact, type ContactSettings, type Way } from "@/lib/clientContact";
import SettingsShell, { SavedFlash, useInstantSave, type Access } from "../SettingsShell";

export default function ContactPage() {
  const t = useTranslations("settings");
  return <SettingsShell title={t("nav.contact")}>{(a) => <Form a={a} />}</SettingsShell>;
}

function Form({ a }: { a: Access }) {
  const { lang } = useLang();
  const T = (en: string, vi: string) => (lang === "vi" ? vi : en);
  const [ready, setReady] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  // Saves the moment a switch moves (Dec 13, Settings rule R3): no Save button.
  const s = useInstantSave<ContactSettings>(DEFAULT_CONTACT, async (next) => {
    const v = a.demo ? next : await rpc<ContactSettings>("contact_settings_save", { p_salon: a.salonId, p: next });
    if (!a.demo) rememberContact(a.salonId, v);
    return v;
  });

  useEffect(() => {
    if (a.demo) { s.load(DEFAULT_CONTACT); setReady(true); return; }
    void rpc<ContactSettings>("contact_settings_get", { p_salon: a.salonId })
      .then((x) => { s.load(x); rememberContact(a.salonId, x); setReady(true); })
      .catch((e: Error) => setLoadErr(e.message));
  }, [a.demo, a.salonId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <div className="card pad" aria-busy="true">{loadErr || T("Loading…", "Đang tải…")}</div>;
  const owner = a.role === "owner";
  const ROLE: Record<Role, string> = { owner: T("Owner", "Chủ tiệm"), manager: T("Manager", "Quản lý"), front_desk: T("Front desk", "Lễ tân"), tech: T("Tech", "Thợ") };
  const d = s.value;
  const flip = (way: Way, r: Role, on: boolean) =>
    s.change((x) => ({ ...x, [way]: on ? [...x[way].filter((y) => y !== r), r] : x[way].filter((y) => y !== r) }));

  const block = (way: Way, title: string, sub: string) => (
    <SettingSection title={title} lead={sub}>
      <SettingRow label={ROLE.owner} desc={T("Always has it", "Luôn có")} value={T("Always", "Luôn có")} />
      {OTHER_ROLES.map((r) => (
        <SettingRow key={r} label={ROLE[r]} data-testid={`ct-${way}-${r}`}
          control={owner
            ? <Switch label={`${title}: ${ROLE[r]}`} on={d[way].includes(r)} onChange={(v) => flip(way, r, v)} />
            : undefined}
          value={owner ? undefined : d[way].includes(r) ? T("On", "Bật") : T("Off", "Tắt")} />
      ))}
    </SettingSection>
  );

  return (
    <div className="si-page" data-testid="contact-settings">
      <SavedFlash status={s.status} />
      {a.demo && <div className="demo">{T("Test version: saved on this device only.", "Bản thử: chỉ lưu trên máy này.")}</div>}
      <p className="sset-lead">{T("Only you, the owner, see a client's full phone number. Pick who else gets a Call and a Text button on a booking: they reach the client without seeing the number.",
        "Chỉ chủ tiệm thấy đủ số điện thoại của khách. Chọn ai được nút Gọi và Nhắn trên lịch hẹn: họ liên lạc khách mà không thấy số.")}</p>
      {!owner && <Banner tone="info">{T("Only the owner can change this.", "Chỉ chủ tiệm được đổi phần này.")}</Banner>}
      {s.err && <Banner tone="bad" onClose={s.clearErr}>{s.err}</Banner>}
      {block("call", T("Call button", "Nút Gọi"), T("Opens the phone app with the number filled in.", "Mở ứng dụng gọi với số đã điền sẵn."))}
      {block("text", T("Text button", "Nút Nhắn"), T("Opens Messages with a reminder already written.", "Mở tin nhắn với lời nhắc đã viết sẵn."))}
      <SettingSection title={T("Good to know", "Cần biết")}>
        <SettingRow label={T("Every tap is logged", "Mỗi lần bấm được lưu")} desc={T("Every Call and Text tap is saved in the Activity log: who, which client, when.", "Mỗi lần bấm Gọi và Nhắn được lưu trong Nhật ký: ai, khách nào, lúc nào.")} />
        <SettingRow label={T("Sent from that device", "Gửi từ máy đó")} desc={T("The text goes from the phone or iPad that taps it, not from PolishOS.", "Tin nhắn gửi từ điện thoại hoặc iPad bấm nút, không phải từ PolishOS.")} />
        <SettingRow label={T("The phone app may show the number", "Ứng dụng gọi có thể hiện số")} desc={T("The phone app on that device may still show the number while dialing.", "Ứng dụng gọi trên máy đó có thể vẫn hiện số khi gọi.")} />
      </SettingSection>
    </div>
  );
}
