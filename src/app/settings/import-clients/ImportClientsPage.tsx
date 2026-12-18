"use client";
// Settings → Clients & booking → Import clients (Dec 18). A salon moving from Square, Vagaro or a plain spreadsheet
// brings its client list in one go, on setup day or any day after. Also a row on the setup checklist.
// Flow (one job per step, one dark button): pick a CSV → check what we found (columns guessed, every number honest)
// → Import n clients → result with Open Clients + Undo. The file is read on this device; only clean rows are sent,
// in pieces, so a weak connection loses nothing (Retry continues where it stopped).
// Honest rules: text permission is never copied, nothing on file is renamed, every skipped row says why.
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Banner, Button, DataTable, Dialog, SettingRow, SettingSection, type DtCol } from "@/components/kit";
import { useLang } from "@/components/AppProviders";
import { rpc } from "@/lib/auth";
import { fmtPhone } from "@/lib/onboarding/data";
import {
  BATCH, FIELDS, NO_RESULT, addResults, batches, guessMapping, isSpreadsheetBinary, mappingUsable, overLimit, prepare, skippedCsv, toSheet,
  type CleanRow, type Field, type ImportResult, type Mapping, type Sheet,
} from "@/lib/clientImport";
import SettingsShell, { type Access } from "../SettingsShell";

export default function ImportClientsPage() {
  const t = useTranslations("settings");
  return <SettingsShell title={t("nav.importClients")}>{(a) => <Importer a={a} />}</SettingsShell>;
}

type Step = { kind: "pick" } | { kind: "review" } | { kind: "sending"; done: number } | { kind: "stopped"; done: number; err: string } | { kind: "done" };

function Importer({ a }: { a: Access }) {
  const { lang } = useLang();
  const T = (en: string, vi: string) => (lang === "vi" ? vi : en);
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [map, setMap] = useState<Mapping | null>(null);
  const [err, setErr] = useState("");
  const [step, setStep] = useState<Step>({ kind: "pick" });
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<ImportResult>(NO_RESULT);
  const [batch, setBatch] = useState("");
  const [askUndo, setAskUndo] = useState(false);
  const [undone, setUndone] = useState<{ removed: number; kept: number } | null>(null);
  const [undoErr, setUndoErr] = useState("");

  const prep = useMemo(() => (sheet && map ? prepare(sheet, map) : null), [sheet, map]);
  const n = prep?.rows.length ?? 0;
  const too = sheet ? overLimit(sheet) : 0;

  const FIELD: Record<Field, string> = {
    name: T("Full name", "Họ tên"), first: T("First name", "Tên"), last: T("Last name", "Họ"), phone: T("Phone", "Điện thoại"),
    email: T("Email", "Email"), birthday: T("Birthday", "Sinh nhật"), notes: T("Notes", "Ghi chú"),
  };

  async function read(f: File | undefined) {
    if (!f) return;
    setErr(""); setUndone(null);
    if (isSpreadsheetBinary(f.name)) {
      setErr(T(`"${f.name}" is an Excel or Numbers file. Open it, choose File → Save as (or Download) → CSV, then pick that file.`,
        `"${f.name}" là tệp Excel hoặc Numbers. Mở tệp, chọn File → Save as (hoặc Download) → CSV, rồi chọn tệp đó.`));
      return;
    }
    if (f.size > 10 * 1024 * 1024) { setErr(T("This file is over 10 MB. Export only the client list (name, phone, email).", "Tệp lớn hơn 10 MB. Chỉ xuất danh sách khách (tên, điện thoại, email).")); return; }
    const s = toSheet(await f.text());
    if (!s.rows.length) { setErr(T("We found no rows in this file. Check that it is the client list.", "Không thấy dòng nào trong tệp. Xem lại có phải danh sách khách không.")); return; }
    setFileName(f.name); setSheet(s); setMap(guessMapping(s.head)); setStep({ kind: "review" }); setResult(NO_RESULT);
  }

  async function send(from: number) {
    if (!prep) return;
    const id = batch || crypto.randomUUID();
    setBatch(id);
    const parts = batches(prep.rows, BATCH);
    let total = from === 0 ? NO_RESULT : result;
    for (let i = Math.floor(from / BATCH); i < parts.length; i++) {
      setStep({ kind: "sending", done: i * BATCH });
      try {
        const body = parts[i].map(({ line: _l, ...r }) => r); // eslint-disable-line @typescript-eslint/no-unused-vars
        const r = a.demo ? { added: body.length, matched: 0, filled: 0 } : await rpc<ImportResult>("client_import", { p_salon: a.salonId, p_batch: id, p_rows: body });
        total = addResults(total, r);
        setResult(total);
      } catch (e) {
        setStep({ kind: "stopped", done: i * BATCH, err: (e as Error).message });
        return;
      }
    }
    setStep({ kind: "done" });
  }

  async function undo() {
    setUndoErr("");
    try {
      const r = a.demo ? { removed: result.added, kept: 0 } : await rpc<{ removed: number; kept: number }>("client_import_undo", { p_salon: a.salonId, p_batch: batch });
      setUndone(r); setAskUndo(false);
    } catch (e) { setUndoErr((e as Error).message); }
  }

  function downloadSkipped() {
    if (!sheet || !prep) return;
    const url = URL.createObjectURL(new Blob([skippedCsv(sheet, prep.skipped)], { type: "text/csv" }));
    const el = document.createElement("a"); el.href = url; el.download = "clients-not-imported.csv"; el.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const startOver = () => { setSheet(null); setMap(null); setFileName(""); setErr(""); setStep({ kind: "pick" }); setBatch(""); setResult(NO_RESULT); setUndone(null); if (input.current) input.current.value = ""; };

  const picker = (
    <input ref={input} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden data-testid="import-file"
      onChange={(e) => void read(e.target.files?.[0])} />
  );

  /* ---------- 1. pick a file ---------- */
  if (step.kind === "pick") return (
    <div className="si-page cim" data-testid="import-clients">
      {picker}
      {a.demo && <div className="demo">{T("Test version: nothing is saved.", "Bản thử: không lưu gì.")}</div>}
      <p className="sset-lead">{T("Bring your client list from Square, Vagaro or any spreadsheet. Names, phones, emails, birthdays and notes come in. You can undo it after.",
        "Mang danh sách khách từ Square, Vagaro hoặc bảng tính bất kỳ. Tên, điện thoại, email, sinh nhật và ghi chú được nhập. Có thể hoàn tác sau đó.")}</p>
      {err && <Banner tone="bad" title={T("Can't read this file", "Không đọc được tệp")} onClose={() => setErr("")}>{err}</Banner>}
      <div className={`cim-drop${drag ? " on" : ""}`} data-testid="import-drop"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void read(e.dataTransfer.files?.[0]); }}>
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M7 10l5 5 5-5M4 17v3h16v-3" /></svg>
        <b>{T("Drop your CSV file here", "Thả tệp CSV vào đây")}</b>
        <span className="cap">{T("or", "hoặc")}</span>
        <Button variant="primary" onClick={() => input.current?.click()} data-testid="import-pick">{T("Choose a file", "Chọn tệp")}</Button>
      </div>
      <SettingSection title={T("Where to find the file", "Tìm tệp ở đâu")}>
        <SettingRow label="Square" desc={T("Customers → Customer directory → Import/Export → Export customers. Square emails a CSV.", "Customers → Customer directory → Import/Export → Export customers. Square gửi tệp CSV qua email.")} />
        <SettingRow label="Vagaro" desc={T("Reports → Customers → Customer list → Export → CSV.", "Reports → Customers → Customer list → Export → CSV.")} />
        <SettingRow label={T("Excel or Google Sheets", "Excel hoặc Google Sheets")} desc={T("File → Save as / Download → CSV. One client per row, column names on the first row.", "File → Save as / Download → CSV. Mỗi dòng một khách, tên cột ở dòng đầu.")} />
      </SettingSection>
      <Rules T={T} />
    </div>
  );

  if (!sheet || !map || !prep) return null;

  /* ---------- 4. done ---------- */
  if (step.kind === "done") {
    const skippedN = prep.skipped.length + too;
    return (
      <div className="si-page cim" data-testid="import-clients">
        {undone
          ? <Banner tone="info" title={T(`${undone.removed} clients removed`, `Đã gỡ ${undone.removed} khách`)} data-testid="import-undone">
              {undone.kept ? T(`${undone.kept} kept: they already have a ticket, booking, gift card or points.`, `Giữ ${undone.kept}: đã có phiếu, lịch hẹn, thẻ quà hoặc điểm.`) : T("Clients you already had are not touched.", "Khách có sẵn không bị đổi.")}
            </Banner>
          : <Banner tone="ok" title={T(`${result.added + result.matched} clients imported`, `Đã nhập ${result.added + result.matched} khách`)} data-testid="import-done">
              {T(`From ${fileName}.`, `Từ ${fileName}.`)}
            </Banner>}
        <SettingSection>
          <SettingRow label={T("New clients", "Khách mới")} value={<b className="num" data-testid="res-added">{result.added}</b>} />
          <SettingRow label={T("Already on file", "Đã có sẵn")} desc={T(`Matched by phone or name. ${result.filled} got missing details filled in; nothing was renamed.`, `Khớp theo số điện thoại hoặc tên. ${result.filled} khách được điền thêm chỗ trống; không đổi tên ai.`)}
            value={<b className="num" data-testid="res-matched">{result.matched}</b>} />
          <SettingRow label={T("Not imported", "Không nhập")} desc={skippedN ? T("No name and no phone, or over the 5,000 row limit.", "Không tên và không số, hoặc quá 5.000 dòng.") : undefined}
            value={<b className="num" data-testid="res-skipped">{skippedN}</b>}
            control={prep.skipped.length ? <Button size="sm" onClick={downloadSkipped} data-testid="res-download">{T("Download them", "Tải về")}</Button> : undefined} />
        </SettingSection>
        <div className="cim-acts">
          <Link className="btn primary" href="/clients" data-testid="open-clients">{T("Open Clients", "Mở danh sách khách")}</Link>
          <Button onClick={startOver}>{T("Import another file", "Nhập tệp khác")}</Button>
          {!undone && result.added > 0 && <Button variant="ghost" className="cim-undo" onClick={() => setAskUndo(true)} data-testid="import-undo">{T("Undo this import", "Hoàn tác lần nhập này")}</Button>}
        </div>
        {askUndo && <Dialog title={T(`Remove the ${result.added} new clients?`, `Gỡ ${result.added} khách mới?`)} onClose={() => setAskUndo(false)} testId="undo-ask"
          footer={<>
            <Button onClick={() => setAskUndo(false)}>{T("Keep them", "Giữ lại")}</Button>
            <Button variant="primary" className="ad-danger-yes" onClick={() => void undo()} data-testid="undo-yes">{T("Yes, remove", "Có, gỡ")}</Button>
          </>}>
          <p>{T("Only clients this import added are removed. Anyone who already has a ticket, booking, gift card or points stays. Details filled in on clients you already had stay too.",
            "Chỉ gỡ khách mà lần nhập này thêm vào. Ai đã có phiếu, lịch hẹn, thẻ quà hoặc điểm vẫn được giữ. Thông tin đã điền thêm cho khách có sẵn cũng giữ nguyên.")}</p>
          {undoErr && <Banner tone="bad">{undoErr}</Banner>}
        </Dialog>}
      </div>
    );
  }

  /* ---------- 2 + 3. check, then send ---------- */
  const busy = step.kind === "sending";
  const usable = mappingUsable(map);
  const cols: DtCol<CleanRow>[] = [
    { key: "name", head: FIELD.name, cell: (r) => r.name || <span className="cap">{T("No name", "Không tên")}</span> },
    { key: "phone", head: FIELD.phone, cell: (r) => (r.phone ? <span className="num">{fmtPhone(r.phone.slice(2))}</span> : <span className="cap">—</span>) },
    { key: "email", head: FIELD.email, cell: (r) => r.email ?? <span className="cap">—</span> },
    { key: "bday", head: FIELD.birthday, cell: (r) => (r.birthday ? new Date(`${r.birthday}T12:00`).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US", { month: "short", day: "numeric" }) : <span className="cap">—</span>) },
  ];
  const doneN = step.kind === "sending" || step.kind === "stopped" ? step.done : 0;

  return (
    <div className="si-page cim" data-testid="import-clients">
      {picker}
      <div className="cim-file">
        <span className="g"><b data-testid="import-name">{fileName}</b>
          <span className="cap">{T(`${sheet.rows.length} rows · ${sheet.head.length} columns`, `${sheet.rows.length} dòng · ${sheet.head.length} cột`)}</span></span>
        <Button size="sm" onClick={() => input.current?.click()} disabled={busy}>{T("Choose another file", "Chọn tệp khác")}</Button>
      </div>

      <div className="set-facts" data-testid="facts">
        <span className="chip" data-testid="fact-ready"><b>{n}</b> {T("clients to import", "khách sẽ nhập")}</span>
        <span className="chip"><b>{n - prep.noPhone}</b> {T("with a phone", "có số điện thoại")}</span>
        {prep.noPhone > 0 && <span className="chip" title={prep.badPhone ? T(`${prep.badPhone} phone numbers weren't 10-digit US numbers`, `${prep.badPhone} số không phải số Mỹ 10 chữ số`) : undefined}>
          <b className="warn">{prep.noPhone}</b> {T("name only", "chỉ có tên")}</span>}
        {prep.merged > 0 && <span className="chip"><b>{prep.merged}</b> {T("repeats joined", "trùng được gộp")}</span>}
        {prep.skipped.length + too > 0 && <span className="chip" data-testid="fact-skip"><b className="warn">{prep.skipped.length + too}</b> {T("can't come in", "không nhập được")}</span>}
      </div>

      {!usable && <Banner tone="warn" title={T("Which column is the name?", "Cột nào là tên?")}>{T("We couldn't tell which column holds names or phones. Pick them below.", "Không đoán được cột tên hoặc số điện thoại. Chọn ở dưới.")}</Banner>}
      {too > 0 && <Banner tone="warn">{T(`Only the first 5,000 rows come in. ${too} more are left out: split the file and import the rest after.`, `Chỉ nhập 5.000 dòng đầu. Còn ${too} dòng: chia tệp và nhập phần còn lại sau.`)}</Banner>}
      {step.kind === "stopped" && <Banner tone="bad" title={T(`Stopped at ${doneN} of ${n}`, `Dừng ở ${doneN} / ${n}`)} data-testid="import-stopped"
        action={<Button size="sm" onClick={() => void send(doneN)} data-testid="import-retry">{T("Try again", "Thử lại")}</Button>}>
        {T(`The first ${doneN} are in. Try again to send the rest (needs internet).`, `${doneN} khách đầu đã vào. Thử lại để gửi phần còn lại (cần internet).`)}
      </Banner>}

      <SettingSection title={T("Columns", "Các cột")} lead={T("We matched these from the first row. Change one if it's wrong.", "Đã khớp theo dòng đầu. Đổi nếu sai.")}>
        {FIELDS.map((f) => (
          <SettingRow key={f} label={FIELD[f]} desc={map[f] >= 0 && sheet.rows[0] ? <span className="cim-eg">{T("e.g.", "vd.")} {sheet.rows[0][map[f]] || "—"}</span> : undefined}
            control={<select className="sel" aria-label={FIELD[f]} value={map[f]} disabled={busy} data-testid={`map-${f}`}
              onChange={(e) => setMap({ ...map, [f]: Number(e.target.value) })}>
              <option value={-1}>{T("Not in the file", "Không có")}</option>
              {sheet.head.map((h, i) => <option key={i} value={i}>{h || T(`Column ${i + 1}`, `Cột ${i + 1}`)}</option>)}
            </select>} />
        ))}
      </SettingSection>

      {n > 0 && <SettingSection title={T("First clients", "Vài khách đầu")}>
        <DataTable cols={cols} rows={prep.rows.slice(0, 5)} rowKey={(r) => String(r.line)} testId="import-preview"
          phone={(r) => ({ title: r.name || T("No name", "Không tên"), meta: [r.phone ? fmtPhone(r.phone.slice(2)) : "", r.email ?? ""].filter(Boolean).join(" · ") })} />
      </SettingSection>}

      <Rules T={T} />

      <div className="cim-acts">
        {busy
          ? <div className="cim-prog" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={doneN} data-testid="import-progress">
              <span className="spin-sm" aria-hidden />{T(`Importing ${Math.min(doneN + BATCH, n)} of ${n}…`, `Đang nhập ${Math.min(doneN + BATCH, n)} / ${n}…`)}
              <span className="cim-bar"><span style={{ width: `${n ? (doneN / n) * 100 : 0}%` }} /></span>
            </div>
          : step.kind !== "stopped" && <Button variant="primary" disabled={!n} onClick={() => void send(0)} data-testid="import-go">
              {n ? T(`Import ${n} clients`, `Nhập ${n} khách`) : T("Pick the name or phone column", "Chọn cột tên hoặc số điện thoại")}
            </Button>}
        {!busy && <Button variant="ghost" onClick={startOver}>{T("Cancel", "Hủy")}</Button>}
      </div>
    </div>
  );
}

function Rules({ T }: { T: (en: string, vi: string) => string }) {
  return (
    <SettingSection title={T("Good to know", "Cần biết")}>
      <SettingRow label={T("No one is added twice", "Không ai bị thêm hai lần")} desc={T("A phone already on file is the same client. We only fill in what's empty and never rename anyone.", "Số điện thoại đã có = cùng một khách. Chỉ điền chỗ trống, không đổi tên ai.")} />
      <SettingRow label={T("Text permission isn't copied", "Không chép quyền nhắn tin")} desc={T("The law needs proof each client said yes to YOUR texts. Ask again at the desk or on the booking page.", "Luật cần bằng chứng khách đồng ý nhận tin của tiệm. Hỏi lại tại quầy hoặc trên trang đặt lịch.")} />
      <SettingRow label={T("You can undo it", "Có thể hoàn tác")} desc={T("Right after, Undo removes the clients this import added. It's in the Activity log too.", "Ngay sau đó, Hoàn tác gỡ khách mà lần nhập thêm vào. Có ghi trong Nhật ký.")} />
    </SettingSection>
  );
}
