"use client";
// Clients = one smart table (design "Twenty CRM ideas" frame A, Dec 13): saved views on top (All · Regulars · Slipping
// away · Birthday this month · No phone), narrowing chips (last visit any dates, usual tech, spent over), sort + columns
// (kept on this device), the care note changed right in the row, one status per row, a footer with counts + sums.
// Phones (<600px) = one card per client + view chips (frame Phone_Clients). Tap a client → side panel (frame B,
// `?c=<id>`, ‹ › walks the shown order); "Open full page ↗" = /clients/<id>.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button, Chip, LeftMenu, OfflineBanner, SyncPill, Toast, TopBar, Page } from "@/components/kit";
import { DateRangePicker, addDaysIso } from "@/components/kit/DatePicker";
import { getProfile, isDesk, last4, listClients, setCare, useWho, type ClientList, type ClientRow, type Profile } from "@/lib/clients";
import { COLS, SORTS, SPENT_STEPS, VIEWS, daysAgo, narrow, readCols, readSort, serverFilter, sortRows, statusOf, summary, techsOf, type Col, type Narrow, type Sort, type View } from "@/lib/clientsView";
import { EditDrawer, initials, useDate } from "./ClientParts";
import { ClientPanel } from "./ClientPanel";

const COLS_KEY = "nailpos.clientCols", SORT_KEY = "nailpos.clientSort";
const usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

function useWide(px: number) {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${px}px)`);
    const on = () => setWide(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [px]);
  return wide;
}

/** A chip that opens a small menu under it (closes on a pick, a tap outside or Esc). */
function ChipMenu({ label, on, sug, testId, children }: { label: ReactNode; on?: boolean; sug?: boolean; testId: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node) && !(e.target as Element).closest?.(".dp-pop")) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="cl4-cm" ref={box}>
      <Chip on={on} suggested={sug} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} data-testid={testId}>{label}<span aria-hidden="true" className="cl4-caret">▾</span></Chip>
      {open && <div className="cl4-menu popin" role="menu">{children(close)}</div>}
    </div>
  );
}
const Item = ({ on, onClick, children, testId }: { on?: boolean; onClick: () => void; children: ReactNode; testId?: string }) => (
  <button type="button" role="menuitemradio" aria-checked={!!on} className={`cl4-item${on ? " on" : ""}`} onClick={onClick} data-testid={testId}>
    <span className="cl4-tick" aria-hidden="true">{on ? "✓" : ""}</span>{children}
  </button>
);

export default function ClientsPage() {
  const t = useTranslations("clients");
  const date = useDate();
  const wide = useWide(600);
  const { who, err } = useWho();
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [n, setN] = useState<Narrow>({});
  const [lastKey, setLastKey] = useState<"any" | "30" | "60" | "custom">("any");
  const [sort, setSort] = useState<Sort>({ key: "last", desc: true });
  const [cols, setCols] = useState<Col[]>(COLS);
  const [list, setList] = useState<ClientList | null>(null);
  const [noPhone, setNoPhone] = useState<number | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [p, setP] = useState<Profile | null>(null);
  const [edit, setEdit] = useState<"new" | "edit" | null>(null);
  const [careAt, setCareAt] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const say = (s: string) => { setToast(s); setTimeout(() => setToast(""), 3000); };
  useEffect(() => { setCols(readCols(localStorage.getItem(COLS_KEY))); setSort(readSort(localStorage.getItem(SORT_KEY))); }, []);
  const saveCols = (c: Col[]) => { setCols(c); localStorage.setItem(COLS_KEY, JSON.stringify(c)); };
  const saveSort = (s: Sort) => { setSort(s); localStorage.setItem(SORT_KEY, JSON.stringify(s)); };
  // ?c=<id> (back from the full page, or a link) opens that client's panel.
  useEffect(() => { const u = new URLSearchParams(location.search); const c = u.get("c"); if (c) setSel(c); if (u.get("new") === "1") setEdit("new"); }, []);
  useEffect(() => {
    const u = new URL(location.href);
    if (sel) u.searchParams.set("c", sel); else u.searchParams.delete("c");
    history.replaceState(history.state, "", u);
  }, [sel]);
  // Ctrl/⌘ K = search.
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); search.current?.focus(); } };
    document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k);
  }, []);

  const filter = serverFilter(view);
  const load = useCallback(async () => {
    if (!who) return;
    try {
      const l = await listClients(who, filter, q);
      setList(l); setLoadErr("");
      if (filter === "all" && !q) setNoPhone(l.rows.filter((r) => !r.phone).length);
    } catch (e) { setLoadErr(navigator.onLine ? (e as Error).message : t("needNet")); }
  }, [who, filter, q, t]);
  useEffect(() => { const h = setTimeout(() => void load(), q ? 250 : 0); return () => clearTimeout(h); }, [load, q]);
  const openOne = useCallback(async (id: string) => {
    if (!who) return;
    try { setP(await getProfile(who, id)); } catch (e) { say((e as Error).message); setSel(null); }
  }, [who]);
  const close = useCallback(() => setSel(null), []);
  useEffect(() => { if (sel) void openOne(sel); else setP(null); }, [sel, openOne]);

  const all = useMemo(() => list?.rows ?? [], [list]);
  const rows = useMemo(() => sortRows(narrow(all, view, n), sort), [all, view, n, sort]);
  const sum = summary(rows);
  const techs = useMemo(() => techsOf(all), [all]);
  // Two clients with the same name: tell them apart by the last 4 digits (and the "Same name" tag).
  const dupes = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of all) if (r.name) m.set(r.name.toLowerCase(), (m.get(r.name.toLowerCase()) ?? 0) + 1);
    return m;
  }, [all]);

  if (err) return <Page width="full" style={{ padding: 24 }}><p className="hint err">{err === "offline" ? t("needNet") : err}</p></Page>;
  if (!who) return <div className="app" aria-busy="true" />;
  const desk = isDesk(who.role);
  const at = sel ? rows.findIndex((r) => r.id === sel) : -1;
  const count = (v: View) => (v === "nophone" ? noPhone : list?.counts[v]);
  const vLabel = (v: View, short = false) => t(short && (v === "lost" || v === "bday") ? (`v_${v}Short` as const) : (`v_${v}` as const));
  const narrowed = !!(n.from || n.to || n.tech || n.spentOver != null);
  const show = (c: Col) => cols.includes(c);

  const lastWord = (iso: string | null) => {
    const d = daysAgo(iso);
    if (d === null) return "—";
    if (d === 0) return t("today");
    if (d === 1) return t("yesterday");
    if (d > 1 && d < 7) return t("daysAgoN", { n: d });
    return date(iso);
  };
  const lastChip = lastKey === "any" ? t("anyTime") : lastKey === "30" ? t("last30") : lastKey === "60" ? t("d60") : `${date(n.from ?? null)} – ${date(n.to ?? null)}`;
  const setLast = (k: typeof lastKey, from?: string, to?: string) => { setLastKey(k); setN((o) => ({ ...o, from, to })); };

  const status = (r: ClientRow, inCard = false) => {
    const s = statusOf(r);
    if (!s) return null;
    if (s.kind === "slipping") return <span className="tag cl4-slip" data-testid="st-slipping">! {t("stSlipping", { n: s.days })}</span>;
    if (s.kind === "nophone" && inCard) return <span className="tag cl4-addph">+ {t("addPhone")}</span>;
    if (s.kind === "nophone") return <button type="button" className="tag cl4-addph" data-testid="st-addphone" onClick={(e) => { e.stopPropagation(); setSel(r.id); }}>+ {t("addPhone")}</button>;
    if (s.kind === "regular") return <span className="tag jade">✓ {t("tag_regular")}</span>;
    return <span className="tag">{t("tag_new")}</span>;
  };
  const saveCare = async (r: ClientRow, v: string) => {
    setCareAt(null);
    if (v.trim() === (r.care_note ?? "").trim()) return;
    try {
      const prof = await getProfile(who, r.id);
      await setCare(who, prof, v);
      setList((l) => l && { ...l, rows: l.rows.map((x) => (x.id === r.id ? { ...x, care_note: v.trim(), care: !!v.trim() } : x)) });
      say(t("careSaved"));
      if (sel === r.id) void openOne(r.id);
    } catch (e) { say(navigator.onLine ? (e as Error).message : t("needNet")); }
  };
  const care = (r: ClientRow) => careAt === r.id
    ? <input className="cl4-care-in" autoFocus defaultValue={r.care_note ?? ""} aria-label={t("careEdit", { name: r.name })} data-testid="care-input"
        onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") void saveCare(r, e.currentTarget.value); if (e.key === "Escape") setCareAt(null); }}
        onBlur={(e) => void saveCare(r, e.currentTarget.value)} />
    : <button type="button" className={`cl4-care${r.care_note ? "" : " empty"}`} aria-label={t("careEdit", { name: r.name })} data-testid="care-cell"
        onClick={(e) => { e.stopPropagation(); setCareAt(r.id); }}>{r.care_note || `+ ${t("careAdd")}`}</button>;
  const name = (r: ClientRow) => (<>
    <span className="cl4-name">{r.name || `••${last4(r.phone)}`}</span>
    {!!r.name && (dupes.get(r.name.toLowerCase()) ?? 0) > 1 && <span className="tag cl2-same" data-testid="same-name">{t("sameName")}</span>}
  </>);
  const colLabel: Record<Col, string> = { no: t("colNo"), phone: t("colPhone"), last: t("colLast"), tech: t("colTech"), visits: t("colVisits"), spent: t("colSpent"), care: t("colCare"), status: t("colStatus") };
  const sortLabel = { last: t("sortLast"), name: t("sortName"), visits: t("sortVisits"), spent: t("sortSpent") };

  return (
    <div className={`app cl-app cl4-app${sel ? " cpx-open" : ""}`}>
      {desk && <LeftMenu active="Clients" salonInitials={initials(who.salonName)} me={who.name[0]} />}
      <div className="col">
        <TopBar title={t("title")} fact={list ? list.counts.all.toLocaleString("en-US") : undefined} back={desk ? undefined : { href: "/t", label: t("back") }}
          find={wide ? <label className="cl4-find"><span aria-hidden="true">⌕</span>
            <input ref={search} type="search" aria-label={t("search")} placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} data-testid="client-search" />
            <kbd>Ctrl K</kbd></label> : undefined}
          action={desk ? <Button variant="primary" onClick={() => setEdit("new")} data-testid="client-new">{t("newClient")}</Button> : undefined}>
          <SyncPill />
        </TopBar>
        <OfflineBanner />
        {who.mode === "demo" && <div className="demo" style={{ margin: "12px 24px 0" }}>{t("demo")}</div>}
        <Page width="full" className="cl4-main">
          {!wide && <input ref={search} className="inp cl4-psearch" type="search" aria-label={t("search")} placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} data-testid="client-search" />}
          {desk && (wide
            ? <nav className="cl4-views" aria-label={t("views")}>
                {VIEWS.map((v) => (
                  <button key={v} type="button" className={`cl4-view${view === v ? " on" : ""}`} aria-pressed={view === v} onClick={() => setView(v)} data-testid={`filter-${v}`}>
                    {vLabel(v)}{count(v) != null && <span className={v === "lost" && count(v) ? "tag cl4-slip" : "cap num"}>{count(v)!.toLocaleString("en-US")}</span>}
                  </button>))}
              </nav>
            : <div className="cl4-pchips" role="group" aria-label={t("views")}>
                {VIEWS.filter((v) => v !== "nophone").map((v) => (
                  <Chip key={v} on={view === v} aria-pressed={view === v} onClick={() => setView(v)} data-testid={`filter-${v}`} className={v === "lost" && view !== v && count(v) ? "cl4-chipwarn" : undefined}>
                    {vLabel(v, true)} {count(v) != null && <span className="num">{count(v)}</span>}
                  </Chip>))}
              </div>)}
          {wide && <div className="cl4-bar">
            <ChipMenu on={lastKey !== "any"} testId="chip-last" label={t("lastChip", { when: lastChip })}>{(done) => (<>
              <Item on={lastKey === "any"} onClick={() => { setLast("any"); done(); }}>{t("anyTime")}</Item>
              <Item on={lastKey === "30"} testId="last-30" onClick={() => { setLast("30", addDaysIso(todayIso(), -30), todayIso()); done(); }}>{t("last30")}</Item>
              <Item on={lastKey === "60"} onClick={() => { setLast("60", undefined, addDaysIso(todayIso(), -60)); done(); }}>{t("d60")}</Item>
              <div className="cl4-mrow"><span className="cap">{t("pickDates")}</span>
                <DateRangePicker label={t("lastRange")} from={n.from ?? addDaysIso(todayIso(), -30)} to={n.to ?? todayIso()} data-testid="last-range"
                  onChange={(f, l) => { setLast("custom", f, l); done(); }} /></div>
            </>)}</ChipMenu>
            {n.tech && <Chip on onClick={() => setN((o) => ({ ...o, tech: undefined }))} aria-label={t("removeF", { what: t("fTech") })} data-testid="chip-tech">{t("techChip", { name: n.tech })} <span aria-hidden="true">✕</span></Chip>}
            {n.spentOver != null && <Chip on onClick={() => setN((o) => ({ ...o, spentOver: undefined }))} aria-label={t("removeF", { what: t("fSpent") })} data-testid="chip-spent">{t("spentChip", { amt: usd(n.spentOver) })} <span aria-hidden="true">✕</span></Chip>}
            <ChipMenu sug testId="chip-add" label={`+ ${t("addFilter")}`}>{(done) => (<>
              <div className="cl4-mh cap">{t("fTech")}</div>
              {techs.map((x) => <Item key={x} on={n.tech === x} onClick={() => { setN((o) => ({ ...o, tech: x })); done(); }}>{x}</Item>)}
              <div className="cl4-mh cap">{t("fSpent")}</div>
              {SPENT_STEPS.map((c) => <Item key={c} on={n.spentOver === c} testId={`spent-${c / 100}`} onClick={() => { setN((o) => ({ ...o, spentOver: c })); done(); }}>{usd(c)}</Item>)}
            </>)}</ChipMenu>
            {narrowed && <button type="button" className="cl4-clear" onClick={() => { setN({}); setLastKey("any"); }}>{t("clearAll")}</button>}
            <span style={{ flex: 1 }} />
            <ChipMenu testId="chip-sort" label={t("sortChip", { key: `${sortLabel[sort.key]} ${sort.desc ? "↓" : "↑"}` })}>{(done) => (<>
              {SORTS.map((k) => <Item key={k} on={sort.key === k} testId={`sort-${k}`} onClick={() => { saveSort({ key: k, desc: k === "name" ? false : true }); done(); }}>{sortLabel[k]}</Item>)}
              <div className="cl4-sep" />
              <Item on={sort.desc} onClick={() => { saveSort({ ...sort, desc: true }); done(); }}>↓ {t("sortDown")}</Item>
              <Item on={!sort.desc} onClick={() => { saveSort({ ...sort, desc: false }); done(); }}>↑ {t("sortUp")}</Item>
            </>)}</ChipMenu>
            <ChipMenu testId="chip-cols" label={t("columns")}>{() => (<>
              {COLS.map((c) => <Item key={c} on={show(c)} testId={`col-${c}`} onClick={() => saveCols(show(c) ? cols.filter((x) => x !== c) : COLS.filter((x) => x === c || cols.includes(x)))}>{colLabel[c]}</Item>)}
            </>)}</ChipMenu>
          </div>}
          {desk && view === "lost" && (list?.counts.lost ?? 0) > 0 && <div className="cl-lostbar fade"><span style={{ flex: 1 }}>{t("lostBanner", { n: list!.counts.lost })}</span>
            <Button size="sm" disabled title={t("textsLater")}>{t("missYou")}</Button></div>}
          {loadErr && <div className="hint err">{loadErr}</div>}

          {wide ? (
            <div className="card cl4-card" aria-busy={!list}>
              <div className="cl4-scroll">
                <table className="cl4-tt">
                  <thead><tr>
                    {show("no") && <th className="w-no">{colLabel.no}</th>}
                    <th>{t("colClient")}</th>
                    {COLS.filter((c) => c !== "no" && show(c)).map((c) => <th key={c} className={c === "visits" || c === "spent" ? "r" : undefined}>{colLabel[c]}</th>)}
                  </tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className={sel === r.id ? "on" : undefined} tabIndex={0} data-testid="client-row" aria-current={sel === r.id ? "true" : undefined}
                        onMouseDown={(e) => { if (e.target instanceof HTMLElement && !e.target.closest("input,button,a")) e.preventDefault(); }}
                        onClick={() => setSel(r.id)} onKeyDown={(e) => { if (e.target !== e.currentTarget) return;
                          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(r.id); }
                          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); ((e.key === "ArrowDown" ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling) as HTMLElement | null)?.focus(); } }}>
                        {show("no") && <td className="cap num">{r.number ?? ""}</td>}
                        <td className="cl4-who">{name(r)}</td>
                        {show("phone") && <td className="num">{r.phone ? `••${last4(r.phone)}` : <span className="cap">{t("noPhone")}</span>}</td>}
                        {show("last") && <td>{lastWord(r.last_visit)}</td>}
                        {show("tech") && <td>{r.usual_staff ?? <span className="cap">—</span>}</td>}
                        {show("visits") && <td className="r num">{r.visits}</td>}
                        {show("spent") && <td className="r num">{usd(r.spent ?? 0)}</td>}
                        {show("care") && <td className="cl4-carec">{care(r)}</td>}
                        {show("status") && <td>{status(r)}</td>}
                      </tr>))}
                  </tbody>
                </table>
                {list && !rows.length && <div className="cl4-empty cap">{narrowed ? <>{t("noMatch")} · <button type="button" className="cl4-clear" onClick={() => { setN({}); setLastKey("any"); }}>{t("clearAll")}</button></> : q ? t("noneFound") : t("none")}</div>}
              </div>
              <div className="cl4-foot cap num" data-testid="clients-foot">
                <span>{t("footCount", { n: (list?.counts.all ?? 0).toLocaleString("en-US"), m: sum.count.toLocaleString("en-US") })}</span>
                <span className="cl4-fsep" /><span>{t("footAvg", { n: sum.avgVisits })}</span>
                <span className="cl4-fsep" /><span>{t("footSum", { amt: usd(sum.spent) })}</span>
                <span style={{ flex: 1 }} /><span>{t("footSaved")}</span>
              </div>
            </div>
          ) : (
            <div className="cl4-cards" aria-busy={!list}>
              {rows.map((r) => (
                <button key={r.id} type="button" className={`cl4-pcard${sel === r.id ? " on" : ""}`} data-testid="client-row" onClick={() => setSel(r.id)}>
                  <span className="cl4-pl1">{name(r)}<span style={{ flex: 1 }} /><b className="num">{usd(r.spent ?? 0)}</b></span>
                  <span className="cap num cl4-pl2">{[r.number ? t("clientNo", { n: r.number }) : "", r.phone ? `••${last4(r.phone)}` : t("noPhone"), lastWord(r.last_visit), r.usual_staff ?? ""].filter(Boolean).join(" · ")}</span>
                  {statusOf(r) && <span className="cl4-pl3">{status(r, true)}</span>}
                </button>))}
              {list && !rows.length && <div className="cl4-empty cap">{q ? t("noneFound") : t("none")}</div>}
            </div>
          )}
        </Page>
      </div>
      {sel && p && p.id === sel && <ClientPanel key={p.id} who={who} p={p} onClose={close} reload={() => { void openOne(p.id); void load(); }} say={say}
        onPrev={at > 0 ? () => setSel(rows[at - 1].id) : undefined} onNext={at >= 0 && at < rows.length - 1 ? () => setSel(rows[at + 1].id) : undefined} />}
      {edit && <EditDrawer who={who} p={edit === "edit" ? p : null} onClose={() => setEdit(null)} onSaved={(id) => { setEdit(null); say(t("saved")); void load(); setSel(id); void openOne(id); }} />}
      {toast && <Toast>{toast}</Toast>}
    </div>
  );
}
