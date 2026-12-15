"use client";
// Tech phone 4/5 · My clients (Dec 14, Oliver: "search the name client … rebooking"). Only the clients I did or booked,
// phone as ••last 4. Due back first (their own rhythm, or every 3 weeks), then everyone newest visit first.
// Tap = a small sheet: what I did last time, their rhythm, and one Rebook button that says the day + time.
import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Dialog, Empty } from "@/components/kit";
import { fromDayKey } from "@/lib/booking/grid";
import { gapOf, isDue, lateDays, rebookHref, rebookPlan, splitClients, type MyClient } from "@/lib/booking/myClients";
import { can, useRolePerms } from "@/lib/roles";
import { TechShell, useTechClientsOn, useTechMe } from "../tech";
import { timeOf, useMyClients } from "../data";

const dateOf = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const fmtMin = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const dayLabel = (d: string) => fromDayKey(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export default function TechClients() {
  const t = useTranslations("techClients");
  const { me, err } = useTechMe();
  const clientsOn = useTechClientsOn(me);
  const [q, setQ] = useState("");
  const { list, offline } = useMyClients(me, q);
  const [open, setOpen] = useState<MyClient | null>(null);
  const now = useMemo(() => new Date(), []);
  const { due, recent } = useMemo(() => splitClients(list ?? [], now), [list, now]);
  const perms = useRolePerms(me?.live ? me.salonId : "demo", !me?.live);
  const mayBook = !!me && can(perms, me.role, "tech.book", me.id);

  const row = (c: MyClient) => {
    const late = lateDays(c, now);
    const tag = c.nextAt ? <span className="tag" data-testid="cl-booked">{t("booked", { day: dateOf(c.nextAt) })}</span>
      : isDue(c, now) ? <span className={`tag ${late > 0 ? "warn" : "tcl-soon"}`} data-testid="cl-due">{late > 0 ? t("late", { n: late }) : t("dueSoon")}</span> : null;
    return (
      <button key={c.id} type="button" className="opt tcl-row" data-testid="my-client" onClick={() => setOpen(c)}>
        <span className="av" aria-hidden="true">{c.name[0]}</span>
        <span className="bw-grow">
          <b>{c.name}</b>
          <span className="cap">{c.lastAt ? [dateOf(c.lastAt), c.last.map((s) => s.name).join(" + "), t("visits", { n: c.visits })].filter(Boolean).join(" · ") : t("newClient")}</span>
        </span>
        {tag}
      </button>
    );
  };

  return (
    <TechShell title={t("title")} me={me} err={err}>
      {!clientsOn ? <Empty testId="cl-off" title={t("offTitle")} action={<Link className="btn" href="/t">{t("offHome")}</Link>}>{t("offText")}</Empty> : <>
      <input className="inp" type="search" aria-label={t("search")} placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} data-testid="cl-search" />
      {offline && <p className="cap" data-testid="cl-offline">{t("offline")}</p>}
      {list === null ? <div aria-busy="true" style={{ minHeight: 120 }} />
        : list.length === 0 ? <p className="cap" data-testid="cl-empty">{q ? t("noMatch", { q }) : t("none")}</p>
        : <>
          {due.length > 0 && <section aria-label={t("dueTitle")} data-testid="cl-due-list">
            <h2 className="tcl-h">{t("dueTitle")} <span className="cap">· {due.length}</span></h2>
            <div className="group">{due.map(row)}</div>
          </section>}
          {recent.length > 0 && <section aria-label={t("recentTitle")} data-testid="cl-recent-list">
            <h2 className="tcl-h">{q ? t("results") : t("recentTitle")}</h2>
            <div className="group">{recent.map(row)}</div>
          </section>}
        </>}
      {open && <ClientSheet c={open} now={now} mayBook={mayBook} onClose={() => setOpen(null)} />}
      </>}
    </TechShell>
  );
}

function ClientSheet({ c, now, mayBook, onClose }: { c: MyClient; now: Date; mayBook: boolean; onClose: () => void }) {
  const t = useTranslations("techClients");
  const plan = c.lastAt ? rebookPlan(new Date(c.lastAt), gapOf(c), now) : null;
  const gapWeeks = Math.round(gapOf(c) / 7);
  const total = c.last.reduce((x, s) => x + s.cents, 0);
  return (
    <Dialog title={c.name} onClose={onClose} testId="cl-sheet"
      footer={c.nextAt
        ? <Link className="btn primary block" href={`/t/schedule?d=${c.nextAt.slice(0, 10)}`} data-testid="cl-see">{t("seeBooking", { when: `${dateOf(c.nextAt)} · ${timeOf(c.nextAt)}` })}</Link>
        : plan && mayBook && c.last.length > 0
          ? <Link className="btn primary block" href={rebookHref(c, c.last, plan)} data-testid="cl-rebook">{t("rebook", { when: `${dayLabel(plan.day)} · ${fmtMin(plan.minute)}` })}</Link>
          : mayBook ? <Link className="btn block" href={`/t/book?client=${encodeURIComponent(c.id)}&name=${encodeURIComponent(c.name)}`} data-testid="cl-book">{t("book")}</Link> : null}>
      <p className="cap num" data-testid="cl-phone">{[c.phone, c.number ? `#${c.number}` : null].filter(Boolean).join(" · ")}</p>
      <div className="group">
        <div className="opt"><span className="cap bw-grow">{t("visitsL")}</span><b>{c.visits}</b></div>
        {c.lastAt && <div className="opt"><span className="cap bw-grow">{t("comes")}</span><b data-testid="cl-gap">{c.gapDays ? t("every", { n: gapWeeks }) : t("everyGuess", { n: gapWeeks })}</b></div>}
        {c.lastAt && <div className="opt tcl-stack" data-testid="cl-last"><span className="cap">{t("lastL", { day: dateOf(c.lastAt) })}</span>
          <b>{c.last.map((s) => s.name).join(" + ")}{total ? ` · $${(total / 100).toFixed(0)}` : ""}</b></div>}
        {c.nextAt && <div className="opt"><span className="cap bw-grow">{t("nextL")}</span><b>{dateOf(c.nextAt)} · {timeOf(c.nextAt)}</b></div>}
      </div>
      {!c.nextAt && plan && mayBook && <p className="cap">{t("rebookWhy")}</p>}
      {!mayBook && <p className="cap" data-testid="cl-book-off">{t("bookOff")}</p>}
    </Dialog>
  );
}
