"use client";
// Settings → Card reader: the salon's Stripe readers (online / offline), add one by its 3-word pairing code, remove one.
import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Banner, Button, Dialog, Field, SettingRow, SettingSection } from "@/components/kit";
import { api } from "@/lib/api";
import SettingsShell, { type Access } from "../SettingsShell";

type Reader = { id: string; label: string; simulated: boolean; status: string; device: string };
type List = { on?: boolean; connected?: boolean; test?: boolean; readers: Reader[] };

export default function ReaderPage() {
  const t = useTranslations("settings");
  return <SettingsShell title={t("nav.reader")}>{(a) => <Readers a={a} />}</SettingsShell>;
}

function Readers({ a }: { a: Access }) {
  const t = useTranslations("settings.reader");
  const [list, setList] = useState<List | null>(null);
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("Front desk");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    setErr("");
    if (a.demo) { setList((c) => c ?? { on: true, connected: true, test: true, readers: [{ id: "tmr_demo", label: "Front desk", simulated: true, status: "online", device: "Stripe Reader S710" }] }); return; }
    try { setList(await api<List>(`/api/stripe/reader?salonId=${a.salonId}`)); } catch (e) { setErr((e as Error).message); }
  }, [a.demo, a.salonId]);
  useEffect(() => { void load(); }, [load]);

  const ok = code.trim().split(/[-\s]+/).filter(Boolean).length === 3;
  const pair = async (c: string) => {
    setBusy(true); setErr("");
    try {
      if (!a.demo) await api("/api/stripe/reader", { salonId: a.salonId, code: c, label: label.trim() || "Front desk" });
      setCode(""); await load();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Reader | null>(null);
  const remove = async (r: Reader) => {
    setBusy(true); setErr("");
    try {
      if (a.demo) setList((c) => c && { ...c, readers: c.readers.filter((x) => x.id !== r.id) });
      else { await api("/api/stripe/reader", { salonId: a.salonId, remove: r.id }); await load(); }
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  if (!list && !err) return <p className="cap" role="status">{t("loading")}</p>;
  const noStripe = list && (list.on === false || !list.connected);
  return (
    <div className="si-page" data-testid="settings-reader">
      {noStripe && <Banner tone="info">{list?.on === false ? t("off") : <>{t("needStripe")} <Link href="/settings/payments">{t("toPayments")}</Link></>}</Banner>}
      {err && <Banner tone="bad" onClose={() => setErr("")}>{err}</Banner>}
      <SettingSection title={t("title")}>
        {list?.readers.map((r) => (
          <SettingRow key={r.id} label={r.label} desc={r.simulated ? t("testReader") : r.device}
            value={<span className={`pill ${r.status === "online" ? "ok" : "warn"}`}>{r.status === "online" && <span className="pill-ic" aria-hidden>✓</span>}{r.status === "online" ? t("online") : r.status === "offline" ? t("offline") : t("unknown")}</span>}
            control={<Button size="sm" disabled={busy} onClick={() => setRemoving(r)}>{t("remove")}</Button>} />
        ))}
        {list && !list.readers.length && <SettingRow label={t("none")} />}
        {!noStripe && <SettingRow label={list?.readers.length ? t("addAnother") : t("add")} desc={t("s1")}
          control={<>
            <Button size="sm" variant="ghost" onClick={() => void load()} disabled={busy}>{t("refresh")}</Button>
            <Button size="sm" data-testid="reader-add" onClick={() => setAdding(true)}>{t("addShort")}</Button>
          </>} />}
      </SettingSection>
      {adding && (
        <Dialog title={list?.readers.length ? t("addAnother") : t("add")} onClose={() => setAdding(false)} testId="reader-dialog"
          help={<>{t("s1")} {t("s2")} {t("s3")}</>}
          footer={<>
            <Button variant="primary" block disabled={!ok || busy} onClick={() => void pair(code).then(() => setAdding(false))}>{t("connect")}</Button>
            {list?.test && <Button variant="ghost" block disabled={busy} onClick={() => void pair("simulated-s710").then(() => setAdding(false))}>{t("useTest")}</Button>}
          </>}>
          <Field id="rc" label={t("code")} placeholder="tempo-quote-lima" autoCapitalize="none" value={code} onChange={(e) => setCode(e.target.value)} />
          <Field id="rl" label={t("name")} value={label} onChange={(e) => setLabel(e.target.value)} />
        </Dialog>
      )}
      {removing && (
        <Dialog title={t("remove")} onClose={() => setRemoving(null)} testId="reader-remove"
          footer={<Button variant="primary" block disabled={busy} data-testid="reader-remove-yes" onClick={() => { const r = removing; setRemoving(null); void remove(r); }}>{t("remove")}</Button>}>
          <p className="dlg-help" style={{ color: "var(--ink)" }}>{t("removeAsk", { name: removing.label })}</p>
        </Dialog>
      )}
    </div>
  );
}
