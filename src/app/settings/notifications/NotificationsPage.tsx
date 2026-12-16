"use client";
// Settings → Safety + records → Notifications (board "Settings, Activity log + Timesheet" → Notifications.dc.html):
// who gets alerts (owner + managers the owner picks), a daily summary at closing, and per alert Email / Text.
// Saved on the salon (notify_settings_save); the database queues alerts, /api/cron/notify sends them.
// Alerts not wired yet keep their switch and say "Starts soon".
import { useEffect, useState } from "react";
import { Banner, Chip, SettingRow, SettingSection, Switch } from "@/components/kit";
import { useLang } from "@/components/AppProviders";
import { rpc } from "@/lib/auth";
import { GROUPS, KINDS, channelOf, demoNotify, emptySettings, recipientsOf, type Group, type NotifyPerson, type NotifySettings } from "@/lib/notify";
import SettingsShell, { SavedFlash, useInstantSave, type Access } from "../SettingsShell";
import { ROLES, SMS_CENTS, demoCheckin, emptyCheckin, forRole, saveDemoCheckin, smsMonthCents, type CheckinSettings } from "@/lib/checkinAlerts";
import { formatCents } from "@/lib/money";
import { useTranslations } from "next-intl";
import Link from "next/link";

const WORDS: Record<string, [string, string, string, string]> = {
  refund_big: ["Refund over $50", "Ticket #, amount, and where to see who did it", "Hoàn tiền trên $50", "Số phiếu, số tiền, xem ai làm ở đâu"],
  ticket_canceled: ["A ticket is canceled", "Who canceled it, the reason and the note", "Có phiếu bị huỷ", "Ai huỷ, lý do và ghi chú"],
  discount_big: ["Discount over 20%", "Even when a manager OK'd it", "Giảm giá trên 20%", "Kể cả khi quản lý đã duyệt"],
  drawer_off: ["Cash drawer off at close", "Counted vs expected, more than $5 off", "Két tiền lệch khi đóng ngày", "Đếm được so với dự kiến, lệch hơn $5"],
  pin_locked: ["Someone is locked out by wrong PINs", "3 wrong tries in a row on any device", "Có người bị khoá vì sai PIN", "Sai 3 lần liên tiếp trên bất kỳ máy nào"],
  new_signin: ["New device signs in as you or a manager", "Not you? Sign it out from My sign-ins", "Máy mới đăng nhập bằng tài khoản bạn hoặc quản lý", "Không phải bạn? Đăng xuất ở Đăng nhập của tôi"],
  clock_refused: ["Clock-in refused 3+ times", "Usually someone trying from home", "Chấm công bị từ chối 3+ lần", "Thường là có người chấm công từ nhà"],
  meal_missed: ["Missed meal break", "California: by the 5th hour", "Bỏ giờ nghỉ ăn", "California: trước giờ thứ 5"],
  overtime: ["Overtime coming", "Someone will pass 8h today or 40h this week", "Sắp tăng ca", "Có người sắp quá 8h hôm nay hoặc 40h tuần này"],
  forgot_clockout: ["Forgot to clock out", "Needs a fix in the Timesheet", "Quên chấm giờ ra", "Cần sửa trong Bảng giờ làm"],
  license: ["License expires in 30 days", "Tech's state license", "Bằng hết hạn trong 30 ngày", "Bằng hành nghề của thợ"],
  device_off: ["A salon device is off over a day", "Front desk iPad, time clock, kiosk", "Máy của tiệm tắt hơn 1 ngày", "iPad quầy, máy chấm công, kiosk"],
  plan_failed: ["Plan payment failed", "We try again the next day", "Thanh toán gói thất bại", "Chúng tôi thử lại ngày hôm sau"],
  credit_low: ["Text credit is low", "Below your warn level", "Tín dụng tin nhắn sắp hết", "Dưới mức cảnh báo của bạn"],
};
const GROUP_WORDS: Record<Group, [string, string]> = { money: ["Money", "Tiền"], safety: ["Safety", "An toàn"], team: ["Team + time clock", "Nhân viên + chấm công"], devices: ["Devices + plan", "Thiết bị + gói"] };

export default function NotificationsPage() {
  const { lang } = useLang();
  return <SettingsShell title={lang === "vi" ? "Thông báo" : "Notifications"}>{(a) => <Form a={a} />}</SettingsShell>;
}

function Form({ a }: { a: Access }) {
  const { lang } = useLang();
  const vi = lang === "vi";
  const T = (en: string, v: string) => (vi ? v : en);
  const [ready, setReady] = useState(false);
  const [people, setPeople] = useState<NotifyPerson[]>([]);
  const [loadErr, setLoadErr] = useState("");
  // Saves the moment a switch moves (Dec 13, Settings rule R3).
  const st = useInstantSave<NotifySettings>(emptySettings(), async (next) => {
    if (!a.demo) await rpc("notify_settings_save", { p_salon: a.salonId, p_settings: next });
  });

  useEffect(() => {
    const load = (x: NotifySettings, p: NotifyPerson[]) => { st.load({ ...emptySettings(), ...x }); setPeople(p); setReady(true); };
    if (a.demo) { const d = demoNotify(); load(d.settings, d.people); return; }
    void rpc<{ settings: NotifySettings; people: NotifyPerson[] }[]>("notify_settings_get", { p_salon: a.salonId })
      .then((r) => load(r?.[0]?.settings ?? emptySettings(), r?.[0]?.people ?? []))
      .catch((e: Error) => setLoadErr(e.message));
  }, [a.demo, a.salonId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <div className="card pad" aria-busy="true">{loadErr || T("Loading…", "Đang tải…")}</div>;
  const s = st.value;
  const set = (key: string, ch: "email" | "text", v: boolean) => st.change((x) => ({ ...x, on: { ...x.on, [key]: { ...channelOf(x, key), [ch]: v } } }));
  const picked = recipientsOf(s, people);
  const togglePerson = (id: string) => st.change((x) => {
    const cur = x.to.length ? x.to : people.map((p) => p.id);
    const next = cur.includes(id) ? cur.filter((y) => y !== id) : [...cur, id];
    return { ...x, to: next.length === people.length ? [] : next };
  });
  const noEmail = picked.filter((p) => !p.email);
  const soon = <span className="srow-soon">{T("Starts soon", "Sắp có")}</span>;

  return (
    <div className="si-page" data-testid="notifications">
      <SavedFlash status={st.status} />
      {a.demo && <div className="demo">{T("Test version: saved on this device only, nothing is sent.", "Bản thử: chỉ lưu trên máy này, không gửi gì.")}</div>}
      {(st.err || loadErr) && <Banner tone="bad" onClose={() => { st.clearErr(); setLoadErr(""); }}>{st.err || loadErr}</Banner>}

      <CheckinPart a={a} />

      <SettingSection title={T("Send to", "Gửi cho")} lead={T("Owner and managers you pick. Each one gets the email at their sign-in email.", "Chủ tiệm và quản lý bạn chọn. Mỗi người nhận email ở email đăng nhập của họ.")}>
        <SettingRow stack label={T("People", "Người nhận")}
          desc={noEmail.length > 0 ? <span className="nt-warn">{T(`${noEmail.map((p) => p.name).join(", ")} has no sign-in email yet: add one in My profile → Sign in, or alerts only go by text.`,
            `${noEmail.map((p) => p.name).join(", ")} chưa có email đăng nhập: thêm ở Hồ sơ → Đăng nhập, nếu không chỉ nhận qua tin nhắn.`)}</span> : undefined}
          control={<span className="set-chips" data-testid="nt-people">
            {people.map((p) => (
              <Chip key={p.id} on={picked.some((x) => x.id === p.id)} onClick={() => togglePerson(p.id)}>
                {p.name} · {p.role === "owner" ? T("Owner", "Chủ tiệm") : T("Manager", "Quản lý")}
              </Chip>
            ))}
          </span>} />
        <SettingRow label={<>{T("Daily summary at closing", "Tóm tắt cuối ngày")}{soon}</>}
          desc={T("One email: sales, hours, wrong PINs, refunds, anything that needs you tomorrow.", "Một email: doanh thu, giờ làm, PIN sai, hoàn tiền, việc cần làm ngày mai.")}
          control={<Switch label={T("Daily summary", "Tóm tắt cuối ngày")} on={s.summary} onChange={(v) => st.change((x) => ({ ...x, summary: v }))} />} />
      </SettingSection>

      <div data-testid="nt-table">
        {GROUPS.map((g) => (
          <SettingSection key={g} title={T(...GROUP_WORDS[g])}>
            <div className="srow-cols" aria-hidden><span>Email</span><span>{T("Text", "Tin nhắn")}</span></div>
            {KINDS.filter((k) => k.group === g).map((k) => {
              const w = WORDS[k.key]; const c = channelOf(s, k.key);
              return (
                <SettingRow key={k.key} data-testid={`nt-${k.key}`} label={<>{vi ? w[2] : w[0]}{!k.live && soon}</>} desc={vi ? w[3] : w[1]}
                  control={<span className="srow-dual">
                    <span><Switch label={`${vi ? w[2] : w[0]} · Email`} on={c.email} onChange={(v) => set(k.key, "email", v)} /></span>
                    <span><Switch label={`${vi ? w[2] : w[0]} · ${T("Text", "Tin nhắn")}`} on={c.text} onChange={(v) => set(k.key, "text", v)} /></span>
                  </span>} />
              );
            })}
          </SettingSection>
        ))}
      </div>
      <p className="sset-lead">{T("Texts start once the salon's text number is approved by the carriers. Until then alerts go by email. Every alert also shows in the Activity log.",
        "Tin nhắn bắt đầu khi số nhắn tin của tiệm được nhà mạng duyệt. Trước đó cảnh báo gửi qua email. Mọi cảnh báo cũng hiện trong Nhật ký hoạt động.")}</p>
    </div>
  );
}

/** Check-in alerts (Dec 13): per role, "their client" / "any client", in the app (free). Texting the tech = paid, shown
 *  with its price, not on yet: the owner can say "I want it" so we know. Each person can change their own in My alerts. */
function CheckinPart({ a }: { a: Access }) {
  const t = useTranslations("checkin");
  const tr = useTranslations("account.role");
  const [ready, setReady] = useState(false);
  const st = useInstantSave<CheckinSettings>(emptyCheckin(), async (next) => {
    if (a.demo) { saveDemoCheckin(next); return; }
    await rpc("checkin_settings_save", { p_salon: a.salonId, p_settings: next });
  });
  useEffect(() => {
    if (a.demo) { st.load(demoCheckin()); setReady(true); return; }
    void rpc<CheckinSettings>("checkin_settings_get", { p_salon: a.salonId })
      .then((r) => { st.load({ ...emptyCheckin(), ...(r ?? {}) }); setReady(true); })
      .catch(() => setReady(true)); // older database: defaults shown
  }, [a.demo, a.salonId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ready) return null;
  const s = st.value;
  const set = (r: (typeof ROLES)[number], k: "mine" | "any", v: boolean) =>
    st.change((x) => ({ ...x, roles: { ...x.roles, [r]: { ...forRole(x, r), [k]: v } } }));
  const pick = (sms: CheckinSettings["sms"]) => st.change((x) => ({ ...x, sms }));
  return (
    <>
      <SavedFlash status={st.status} />
      {st.err && <Banner tone="bad" onClose={st.clearErr}>{st.err}</Banner>}
      <SettingSection title={t("secRoles")} lead={t("secRolesLead")} data-testid="ci-roles">
        <div className="srow-cols" aria-hidden><span>{t("colMine")}</span><span>{t("colAny")}</span></div>
        {ROLES.map((r) => {
          const v = forRole(s, r);
          return (
            <SettingRow key={r} data-testid={`ci-role-${r}`} label={tr(r)} desc={t(`roleSub_${r}`)}
              control={<span className="srow-dual">
                <span><Switch label={`${tr(r)} · ${t("colMine")}`} on={v.mine} onChange={(x) => set(r, "mine", x)} /></span>
                <span><Switch label={`${tr(r)} · ${t("colAny")}`} on={v.any} onChange={(x) => set(r, "any", x)} /></span>
              </span>} />
          );
        })}
        <SettingRow label={t("eachPerson")} desc={t("eachPersonSub")} href="/me/alerts" />
      </SettingSection>

      <SettingSection title={t("secCost")} lead={t("secCostLead")} data-testid="ci-cost">
        <SettingRow className="srow-pick" onClick={() => pick("off")} label={<>{t("planApp")}<span className="srow-soon ci-free">{t("free")}</span></>} desc={t("planAppSub")}
          control={<button type="button" className="srow-radio" aria-pressed={s.sms !== "want"} aria-label={t("planApp")} data-testid="ci-plan-app" onClick={(e) => { e.stopPropagation(); pick("off"); }} />} />
        <SettingRow className="srow-pick" onClick={() => pick("want")}
          label={<>{t("planText")}<span className="srow-soon">{t("later")}</span></>}
          desc={<>{t("planTextSub", { cents: SMS_CENTS })} {t("planTextExample", { n: 30, month: formatCents(smsMonthCents(30)) })}<br />{s.sms === "want" ? t("planTextWant") : t("planTextNote")}</>}
          control={<button type="button" className="srow-radio" aria-pressed={s.sms === "want"} aria-label={t("planText")} data-testid="ci-plan-text" onClick={(e) => { e.stopPropagation(); pick("want"); }} />} />
        <p className="sset-lead">{t("costFoot")} <Link href="/settings/texting">{t("costLink")}</Link></p>
      </SettingSection>
    </>
  );
}
