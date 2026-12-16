"use client";
// Cancel a ticket (Dec 15, Oliver picked C): shared pieces for the front desk ticket AND the tech phone, so both read the same.
// Who can do what (one rule, src/lib/checkout/cancel.ts):
//   Front desk / manager / owner = Cancel ticket (reason, owner told) · Keep it open after a tech's ask.
//   Tech = Ask desk to cancel (reason) · Undo their own Start for 5 min while nothing was added.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button, Chip, Dialog } from "@/components/kit";
import { CANCEL_REASONS, cancelReady, type CancelReason } from "@/lib/checkout/cancel";

/** The rule, word for word, on every ticket (desk + tech) so everyone is on the same page. */
export function TicketRule({ className = "" }: { className?: string }) {
  const t = useTranslations("cancel");
  return <p className={`cap tk-rule ${className}`} data-testid="ticket-rule">{t("rule")}</p>;
}

/** Reason words (also "undo_start" from the server). */
export function useReasonWord() {
  const t = useTranslations("cancel");
  return (r: string | null | undefined) => t(`r.${(CANCEL_REASONS as readonly string[]).includes(r ?? "") || r === "undo_start" ? r : "other"}`);
}

/** One dialog for both jobs: the desk cancels (`kind="cancel"`), a tech asks the desk (`kind="ask"`).
 *  Reason chips (round, T4 sentence case), note (needed for Other), red Yes far from Keep (T3). */
export function ReasonDialog({ kind, title, start, startNote = "", onClose, onSend, help }: {
  kind: "cancel" | "ask"; title: string; start?: string; startNote?: string; help?: string;
  onClose: () => void; onSend: (reason: CancelReason, note: string) => Promise<string | null>;
}) {
  const t = useTranslations("cancel");
  const [reason, setReason] = useState<string>(start ?? "");
  const [note, setNote] = useState(startNote);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ready = cancelReady(reason, note);
  const send = async () => {
    if (!ready) { setErr(reason === "other" ? t("noteNeed") : ""); return; }
    setBusy(true); setErr("");
    const e = await onSend(reason as CancelReason, note.trim());
    setBusy(false);
    if (e) setErr(e);
  };
  return (
    <Dialog title={title} onClose={onClose} testId={kind === "cancel" ? "cancel-dlg" : "ask-dlg"} help={help ?? (kind === "cancel" ? t("help") : t("askHelp"))}
      footer={<>
        <Button variant="primary" block className={kind === "cancel" ? "ad-danger-yes" : ""} disabled={!ready || busy} data-testid={kind === "cancel" ? "cancel-yes" : "ask-send"} onClick={() => void send()}>
          {kind === "cancel" ? t("yes") : t("askSend")}
        </Button>
        <Button block onClick={onClose} data-testid="cancel-keep">{t("keep")}</Button>
      </>}>
      <div className="lbl" id="cx-why">{t("why")}</div>
      <div className="cx-reasons" role="group" aria-labelledby="cx-why">
        {CANCEL_REASONS.map((r) => <Chip key={r} on={reason === r} data-testid={`reason-${r}`} onClick={() => { setReason(r); setErr(""); }}>{t(`r.${r}`)}</Chip>)}
      </div>
      <label className="lbl" htmlFor="cx-note">{t("note")}</label>
      <textarea id="cx-note" className="inp" rows={2} maxLength={300} placeholder={t("notePh")} data-testid="cancel-note"
        style={{ height: "auto", padding: 12, resize: "vertical" }} value={note} onChange={(e) => { setNote(e.target.value); setErr(""); }} />
      {err && <p className="hint err" role="alert" data-testid="cancel-err">{err}</p>}
    </Dialog>
  );
}
