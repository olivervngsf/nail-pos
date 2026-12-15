"use client";
// Start (Dec 13, Oliver): the client sat down → the tech taps Start. The ticket opens with the booked services, the
// front desk sees "Started by Kim · 9:15", and the tech lands on the ticket page to add services, then Finish ticket.
import { slideGo } from "@/lib/slideNav";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/kit";
import type { Appt } from "@/lib/booking/appts";
import { startAppt } from "./data";
import type { TechMe } from "./tech";

/** quiet = plain button: when someone is already in the chair, the next client's Start must not compete with Finish (P4: one dark button). */
export function StartButton({ me, a, testId = "start-appt", onError, quiet, from }: { me: TechMe; a: Appt; testId?: string; onError?: (msg: string) => void; quiet?: boolean; from?: string }) {
  const t = useTranslations("tech");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { const href = `/t/ticket/${await startAppt(me, a)}${from ? `?${from}` : ""}`; slideGo("in", () => router.push(href)); }
    catch (e) { onError?.((e as Error).message === "paid" ? t("startPaid") : t("startFailed")); setBusy(false); }
  };
  return <Button variant={quiet ? "default" : "primary"} block disabled={busy} onClick={() => void go()} data-testid={testId}>{busy ? t("starting") : t("start")}</Button>;
}
