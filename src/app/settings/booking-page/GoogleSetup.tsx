"use client";
// Settings → Booking page → Google (Dec 1, Reserve with Google research, option 1): the owner adds the salon's booking
// link (?src=google) to their Google Business Profile. Free, no Google partner approval needed. Bookings that come in
// through it are tagged "Google" on the calendar, so the row knows it works (n bookings from Google, last 30 days).
// The full "Book online" button with PolishOS named on it = Google partner integration, later.
import { useTranslations } from "next-intl";
import { Button, Drawer } from "@/components/kit";

export const GBP_URL = "https://business.google.com/";

export default function GoogleSetup({ link, count, onCopy, onClose }: { link: string; count: number; onCopy: () => void; onClose: () => void }) {
  const t = useTranslations("bookSettings");
  return (
    <Drawer title={t("gTitle")} onClose={onClose} footer={<Button variant="primary" onClick={onClose} data-testid="g-done">{t("gDone")}</Button>}>
      <div className="g-setup" data-testid="google-setup">
        <p className="cap">{t("gLead")}</p>
        <div className={`g-state${count ? " ok" : ""}`} data-testid="g-state">
          <b>{count ? t("gWorking", { n: count }) : t("gNotYet")}</b>
          <span className="cap">{count ? t("gWorkingSub") : t("gNotYetSub")}</span>
        </div>
        <ol className="g-steps">
          <li>
            <b>{t("gStep1")}</b>
            <div className="g-link"><code data-testid="g-link">{link.replace(/^https?:\/\//, "")}</code><Button size="sm" onClick={onCopy} data-testid="g-copy">{t("copyLink")}</Button></div>
          </li>
          <li>
            <b>{t("gStep2")}</b>
            <span className="cap">{t("gStep2Sub")}</span>
            <a className="btn sm" href={GBP_URL} target="_blank" rel="noreferrer" data-testid="g-open">{t("gOpen")} ↗</a>
          </li>
          <li>
            <b>{t("gStep3")}</b>
            <span className="cap">{t("gStep3Sub")}</span>
          </li>
        </ol>
        <ul className="g-notes cap">
          <li>{t("gMatch")}</li>
          <li>{t("gNoBookings")}</li>
          <li>{t("gLater")}</li>
        </ul>
      </div>
    </Drawer>
  );
}
