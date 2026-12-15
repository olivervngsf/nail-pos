"use client";
// Payout sheet (PRD "Tech payout sheet", issue #15): per person for a day / week / any range — services done, pay (commission
// on full price or hourly from clock-ins), card + cash tips (salon keeps none), card fee on tips only where the state allows,
// total, and how it's paid: check vs cash (owner sets % per person). Print the sheet or one slip per person; export CSV for payroll.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Avatar, Button, DataTable, DateRangePicker, DtPerson, LeftMenu, useNarrow, MonthPicker, OfflineBanner, Segmented, SyncPill, Toast, TopBar, Page } from "@/components/kit";
import { rpc } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import { useDesk } from "@/lib/desk";
import { addDays, demoPayout, demoTipMonth, isoDay, lastMonth, nums, payoutCsv, tipSignState, weekStart, type PayLine, type PayoutRow, type TipMonthRow } from "@/lib/closeday";
import { worked } from "@/lib/print/earnings";
import { useEarningsPrint } from "@/app/earnings/Earnings";
import { PrinterSetup, usePrinter } from "@/components/PrinterSetup";
import { usePrintSettings } from "@/lib/print/settings";

const $ = formatCents;
type Range = "today" | "yesterday" | "week" | "last" | "month" | "lastMonth" | "custom";

export default function Payouts() {
  const t = useTranslations("payouts");
  const { desk, err } = useDesk();
  const today = isoDay();
  const [range, setRange] = useState<Range>("week");
  const [from, setFrom] = useState(weekStart(today));
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState<PayoutRow[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [printing, setPrinting] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const narrow = useNarrow();
  const printSlips = useEarningsPrint(desk?.salonId, desk?.mode === "demo");
  const { settings: prints } = usePrintSettings(desk?.salonId, desk?.mode === "demo");
  const printer = usePrinter();
  const f = useFormatter();
  const when = (iso: string) => f.dateTime(new Date(iso), { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
  const [toast, setToast] = useState("");
  const say = (s: string) => { setToast(s); setTimeout(() => setToast(""), 3500); };

  const lastWk = addDays(weekStart(today), -7);
  const thisMo = `${today.slice(0, 7)}-01`, lastMo = lastMonth(today);
  const presets: { key: Range; label: string; from: string; to: string }[] = [
    { key: "today", label: t("today"), from: today, to: today },
    { key: "yesterday", label: t("yesterday"), from: addDays(today, -1), to: addDays(today, -1) },
    { key: "week", label: t("thisWeek"), from: weekStart(today), to: today },
    { key: "last", label: t("lastWeek"), from: lastWk, to: addDays(lastWk, 6) },
    { key: "month", label: t("thisMonth"), from: thisMo, to: today },
    { key: "lastMonth", label: t("lastMonthP"), from: lastMo, to: addDays(thisMo, -1) },
  ];
  const setDates = (a: string, b: string, key?: string) => { setFrom(a); setTo(b); setRange((key as Range) ?? presets.find((p) => p.from === a && p.to === b)?.key ?? "custom"); };
  const pick = (r: Range) => { const p = presets.find((x) => x.key === r); if (p) setDates(p.from, p.to, p.key); };

  const load = useCallback(async () => {
    if (!desk) return;
    setLoadErr("");
    if (desk.mode === "demo") { setRows(demoPayout()); return; }
    try { setRows((await rpc<PayoutRow[]>("payout_sheet", { p_salon: desk.salonId, p_from: from, p_to: to })).map(nums)); }
    catch (e) { setLoadErr(navigator.onLine ? (e as Error).message : t("needNet")); }
  }, [desk, from, to, t]);
  useEffect(() => { void load(); }, [load]);
  // Monthly cash-tip report: who signed their month (by PIN on the salon device).
  const [tipMonth, setTipMonth] = useState(lastMonth(today));
  const [tipRows, setTipRows] = useState<TipMonthRow[] | null>(null);
  useEffect(() => {
    if (!desk) return;
    if (desk.mode === "demo") { setTipRows(demoTipMonth()); return; }
    setTipRows(null);
    rpc<TipMonthRow[]>("tip_report", { p_salon: desk.salonId, p_month: tipMonth }).then((r) => setTipRows(r.map(nums))).catch(() => setTipRows([]));
  }, [desk, tipMonth]);

  if (err) return <Page width="contained" className="pad"><p className="hint err">{err}</p></Page>;
  if (!desk) return <div className="app" aria-busy="true" />;
  const demo = desk.mode === "demo";
  const admin = demo || desk.me.role === "owner" || desk.me.role === "manager";
  const sum = (k: keyof PayoutRow) => (rows ?? []).reduce((a, r) => a + Number(r[k] ?? 0), 0);

  const setPct = async (r: PayoutRow, pct: number) => {
    pct = Math.max(0, Math.min(100, Math.round(pct)));
    const total = r.total_cents, check = Math.round(total * pct / 100);
    setRows((rs) => rs!.map((x) => x.membership_id === r.membership_id ? { ...x, check_pct: pct, check_cents: check, cash_cents: total - check } : x));
    if (demo) return;
    try { await rpc("set_check_pct", { p_membership: r.membership_id, p_pct: pct }); } catch (e) { say((e as Error).message); void load(); }
  };
  const csv = () => {
    const blob = new Blob([payoutCsv(rows ?? [], from, to)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `payroll-${from}-to-${to}.csv`; a.click();
  };
  const period = from === to ? from : `${from} → ${to}`;
  // One paper per person (Bluetooth NETUM: each slip its own job + cut; computer: one page each).
  const printPeople = async (people: PayoutRow[]) => {
    if (!people.length) return say(t("noneToPrint"));
    setPrinting(true);
    try {
      const n = await printSlips(people, desk.salonName, period, (i) => people.length > 1 && setToast(t("printing", { n: i + 1, total: people.length })));
      say(t("printedN", { count: n }));
      printer.refresh();
    } catch (e) { say(t("printFail", { msg: (e as Error).message })); }
    setPrinting(false);
  };
  const payLabel = (r: PayoutRow) => r.pay_type === "commission" ? t("commission", { pct: r.commission_pct ?? 0 })
    : r.pay_type === "hourly" ? t("hourly", { hours: (r.minutes / 60).toFixed(1) }) : r.pay_type === "booth_rent" ? t("booth") : t("noPayType");
  const time = (iso: string) => f.dateTime(new Date(iso), { hour: "numeric", minute: "2-digit" });
  // Tap a person: what the owner wants to know, then every ticket (service + tips).
  const Details = ({ r }: { r: PayoutRow }) => {
    const lines = r.lines ?? [], tips = r.tips_card_cents + r.tips_cash_cents;
    const facts: [string, string][] = [
      [t("avgTicket"), r.tickets ? $(Math.round(r.services_cents / r.tickets)) : "—"],
      [t("tipRate"), r.services_cents ? t("tipRateV", { pct: Math.round(tips * 1000 / r.services_cents) / 10 }) : "—"],
      ...(lines.length ? [[t("firstLast"), `${when(lines[0].at)} · ${time(lines[lines.length - 1].at)}`] as [string, string]] : []),
      ...(r.minutes ? [[t("hours"), (r.minutes / 60).toFixed(1)] as [string, string]] : []),
    ];
    return (
      <div className="po-detail" data-testid={`po-detail-${r.name}`}>
        {narrow && <div className="po-pnums">
          {([[t("services"), r.services_cents], [t("pay"), r.pay_cents], [t("cardTips"), r.tips_card_cents], [t("cashTips"), r.tips_cash_cents],
            [t("feeOnTips"), r.tip_fee_cents], [t("total"), r.total_cents], [t("byCheck"), r.check_cents], [t("inCash"), r.cash_cents]] as [string, number][])
            .map(([k, v]) => <div key={k}><span className="cap">{k}</span><b className="num">{$(v)}</b></div>)}
          <label className="po-ppct"><span className="cap">{t("checkPct")}</span><span>{pctInput(r)}</span></label>
          {printBtn(r)}
        </div>}
        <div className="po-facts">{facts.map(([k, v]) => <div key={k}><span className="cap">{k}</span><b>{v}</b></div>)}</div>
        {lines.length === 0 ? <p className="cap">{t("noTickets")}</p> : (
          <DataTable<PayLine> className="dt-flat dt-sm po-tix" rows={lines} rowKey={(l) => String(l.number)}
            rowAttrs={() => ({ "data-testid": `po-line-${r.name}` })}
            phone={(l) => ({ title: l.services, meta: `#${l.number} · ${when(l.at)}`, value: $(l.services_cents),
              valueSub: l.tip_card_cents || l.tip_cash_cents ? t("tipLine", { tip: $(l.tip_card_cents + l.tip_cash_cents) }) : undefined })}
            cols={[
              { key: "n", head: t("colTicket"), type: "text", cell: (l) => <>#{l.number}<span className="cap" style={{ display: "block" }}>{when(l.at)}</span></> },
              { key: "svc", head: t("colServices"), type: "text", cls: "po-tsvc", cell: (l) => l.services },
              { key: "amt", head: t("colAmount"), type: "money", cell: (l) => $(l.services_cents) },
              { key: "card", head: t("colCardTip"), type: "money", zero: (l) => !l.tip_card_cents, cell: (l) => l.tip_card_cents ? $(l.tip_card_cents) : "—" },
              { key: "cash", head: t("colCashTip"), type: "money", zero: (l) => !l.tip_cash_cents, cell: (l) => l.tip_cash_cents ? $(l.tip_cash_cents) : "—" },
            ]} />
        )}
      </div>
    );
  };

  const pctInput = (r: PayoutRow) => <><input inputMode="numeric" aria-label={t("checkPctFor", { name: r.name })} defaultValue={r.check_pct} key={`${r.membership_id}-${r.check_pct}`}
    onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v !== r.check_pct) void setPct(r, v); }} /> %</>;
  const printBtn = (r: PayoutRow) => <Button size="sm" data-testid={`po-print-${r.name}`} disabled={printing} onClick={() => void printPeople([r])}>{t("printOne")}</Button>;
  const signWords = (r: TipMonthRow) => { const st = tipSignState(r);
    return st === "signed" ? `✓ ${t("signedOn", { when: when(r.signed_at!) })}` : st === "changed" ? t("changedSince", { cash: $(r.signed_cash_cents ?? 0) }) : t("notSigned"); };

  return (
    <div className="app cd-app">
      <LeftMenu active="Close day" salonInitials={desk.salonName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()} me={desk.me.display_name[0]} />
      <div className="col">
        <TopBar back={{ href: "/close-day", label: t("back") }} title={t("title")}><SyncPill /></TopBar>
        <OfflineBanner />
        {demo && <div className="demo" style={{ margin: "12px 24px 0" }}>{t("demo")}</div>}
        {!admin ? <Page width="contained" style={{ padding: "20px var(--page-pad)" }}><p className="hint err">{t("ownerOnly")}</p></Page> : (
          <Page width="contained" style={{ flex: 1, overflow: "auto", padding: "18px var(--page-pad)", display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <Segmented label={t("range")} value={range} onChange={pick}
                options={[{ value: "today", label: t("today") }, { value: "week", label: t("thisWeek") }, { value: "last", label: t("lastWeek") }]} />
              <DateRangePicker label={t("range")} from={from} to={to} max={today} presets={presets} onChange={setDates} data-testid="po-range" />
              <span style={{ flex: 1 }} />
              <Button onClick={() => window.print()} disabled={!rows?.length}>{t("printSheet")}</Button>
              <Button data-testid="po-slips" onClick={() => void printPeople((rows ?? []).filter(worked))} disabled={!rows?.length || printing}>{t("printSlips")}</Button>
              <Button variant="primary" data-testid="po-csv" onClick={csv} disabled={!rows?.length}>{t("exportCsv")}</Button>
            </div>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}><PrinterSetup p={printer} /><Link className="btn ghost sm" href="/settings/printer" data-testid="printer-settings-link">{t("printSettings")}</Link></div>
            {loadErr && <p className="hint err">{loadErr} <Button size="sm" onClick={() => void load()}>{t("retry")}</Button></p>}
            <DataTable<PayoutRow> testId="po-table" className="po-table" rows={rows} rowKey={(r) => r.membership_id}
              loading={t("loading")} empty={t("empty")} totalLabel={t("allStaff")}
              open={open} onToggle={(k) => setOpen(open === k ? null : k)} detail={(r) => <Details r={r} />}
              rowAttrs={(r) => ({ "data-testid": `po-${r.name}`, "data-person": r.name })}
              toggleAttrs={(r) => ({ "data-testid": `po-open-${r.name}` })}
              phone={(r) => ({ lead: <Avatar name={r.name} />, title: r.name, meta: `${payLabel(r)} · ${t("tickets", { count: r.tickets })}`,
                value: $(r.total_cents), valueSub: t("checkShort", { pct: r.check_pct }) })}
              cols={[
                { key: "who", head: t("person"), type: "person", cell: (r) => <DtPerson name={r.name} meta={`${payLabel(r)} · ${t("tickets", { count: r.tickets })}`} /> },
                { key: "svc", head: t("services"), type: "money", cell: (r) => $(r.services_cents), zero: (r) => !r.services_cents, total: $(sum("services_cents")) },
                { key: "pay", head: t("pay"), type: "money", cell: (r) => $(r.pay_cents), zero: (r) => !r.pay_cents, total: $(sum("pay_cents")) },
                { key: "tcard", head: t("cardTips"), type: "money", cell: (r) => $(r.tips_card_cents), zero: (r) => !r.tips_card_cents, total: $(sum("tips_card_cents")) },
                { key: "tcash", head: t("cashTips"), type: "money", cell: (r) => $(r.tips_cash_cents), zero: (r) => !r.tips_cash_cents, total: $(sum("tips_cash_cents")) },
                { key: "fee", head: t("feeOnTips"), type: "money", cell: (r) => $(r.tip_fee_cents), zero: (r) => !r.tip_fee_cents, total: $(sum("tip_fee_cents")) },
                { key: "total", head: t("total"), type: "key", cell: (r) => $(r.total_cents), total: $(sum("total_cents")), totalAttrs: { "data-count": true, "data-testid": "po-total" } },
                { key: "pct", head: t("checkPct"), type: "edit", cell: (r) => pctInput(r) },
                { key: "check", head: t("byCheck"), type: "money", cell: (r) => $(r.check_cents), zero: (r) => !r.check_cents, total: $(sum("check_cents")) },
                { key: "cash", head: t("inCash"), type: "money", cell: (r) => $(r.cash_cents), zero: (r) => !r.cash_cents, total: $(sum("cash_cents")) },
                { key: "act", type: "action", cell: (r) => printBtn(r) },
              ]} />
            <div className="cap">{t("note")}</div>
            <section className="card" style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: 10 }} data-testid="tip-report">
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <div className="h2" style={{ flex: 1 }}>{t("tipReport")}</div>
                <MonthPicker label={t("month")} value={tipMonth} max={today} onChange={setTipMonth} data-testid="tip-month" />
              </div>
              <DataTable<TipMonthRow> className="dt-flat" rows={tipRows} rowKey={(r) => r.membership_id} loading={t("loading")} empty={t("empty")}
                rowAttrs={(r) => ({ "data-testid": `tip-${r.name}` })}
                phone={(r) => ({ lead: <Avatar name={r.name} />, title: r.name, meta: signWords(r), value: $(r.card_cents + r.cash_cents) })}
                cols={[
                  { key: "who", head: t("person"), type: "person", cell: (r) => <DtPerson name={r.name} /> },
                  { key: "card", head: t("cardTips"), type: "money", cell: (r) => $(r.card_cents), zero: (r) => !r.card_cents },
                  { key: "cash", head: t("cashTips"), type: "money", cell: (r) => $(r.cash_cents), zero: (r) => !r.cash_cents },
                  { key: "signed", head: t("signedCol"), type: "text", cell: (r) => <span className={tipSignState(r) === "signed" ? "po-signed" : "po-unsigned"}>{signWords(r)}</span> },
                ]} />
              <div className="cap">{t("tipReportCap")}</div>
            </section>
          </Page>
        )}
      </div>

      {rows && (
        <div className="receipt-print" aria-hidden>
          <div style={{ textAlign: "center", fontWeight: 600, fontSize: 16 }}>{desk.salonName}</div>
          <div style={{ textAlign: "center" }}>{t("title")} · {period}</div>
          <hr />
          {rows.map((r) => (
            <div key={r.membership_id}>
              <b>{r.name}</b>
              {prints.staff.tickets && !!r.lines?.length && <>
                <div className="rl" style={{ fontWeight: 600 }}><span style={{ flex: 1 }}>{t("colTicket")}</span><span style={{ width: "6em", textAlign: "right" }}>{t("colTips")}</span><span style={{ width: "6em", textAlign: "right" }}>{t("colService")}</span></div>
                {r.lines.map((l) => (
                  <div key={l.number} className="rl"><span style={{ flex: 1 }}>#{l.number}</span><span style={{ width: "6em", textAlign: "right" }}>{$(l.tip_card_cents + l.tip_cash_cents)}</span><span style={{ width: "6em", textAlign: "right" }}>{$(l.services_cents)}</span></div>
                ))}
                <hr />
              </>}
              <div className="rl"><span>{t("services")} ({r.tickets})</span><span>{$(r.services_cents)}</span></div>
              <div className="rl"><span>{payLabel(r)}</span><span>{$(r.pay_cents)}</span></div>
              <div className="rl"><span>{t("cardTips")}</span><span>{$(r.tips_card_cents)}</span></div>
              <div className="rl"><span>{t("cashTips")}</span><span>{$(r.tips_cash_cents)}</span></div>
              {r.tip_fee_cents > 0 && <div className="rl"><span>{t("feeOnTips")}</span><span>−{$(r.tip_fee_cents)}</span></div>}
              <div className="rl" style={{ fontWeight: 700 }}><span>{t("total")}</span><span>{$(r.total_cents)}</span></div>
              <div className="rl"><span>{t("byCheck")} ({r.check_pct}%)</span><span>{$(r.check_cents)}</span></div>
              <div className="rl"><span>{t("inCash")}</span><span>{$(r.cash_cents)}</span></div>
              <hr />
            </div>
          ))}
        </div>
      )}
      {toast && <Toast>{toast}</Toast>}
    </div>
  );
}

