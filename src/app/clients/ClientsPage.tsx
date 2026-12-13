"use client";
// Clients list (search, 3 counts, last 4 phone digits, "Same name" tag, dot = needs attention). Tap a client → side
// panel with facts + timeline (design "Twenty CRM ideas" frame B, Dec 3); the list stays put, ‹ › walks the list,
// "Open full page ↗" = /clients/<id>. Phones: the panel is a sheet from the bottom. `?c=<id>` opens a client.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, LeftMenu, OfflineBanner, SyncPill, Toast, TopBar } from "@/components/kit";
import { daysSince, dueBack, getProfile, isDesk, last4, listClients, useWho, type ClientFilter, type ClientList, type ClientRow, type Profile } from "@/lib/clients";
import { EditDrawer, initials, useDate } from "./ClientParts";
import { ClientPanel } from "./ClientPanel";

const COUNTS: { f: ClientFilter; key: "f_all" | "lostShort" | "bdaysShort" }[] = [{ f: "all", key: "f_all" }, { f: "lost", key: "lostShort" }, { f: "bday", key: "bdaysShort" }];

export default function ClientsPage() {
  const t = useTranslations("clients");
  const date = useDate();
  const { who, err } = useWho();
  const [filter, setFilter] = useState<ClientFilter>("all");
  const [q, setQ] = useState("");
  const [list, setList] = useState<ClientList | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [p, setP] = useState<Profile | null>(null);
  const [edit, setEdit] = useState<"new" | "edit" | null>(null);
  const [toast, setToast] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const say = (s: string) => { setToast(s); setTimeout(() => setToast(""), 3000); };
  // ?c=<id> (back from the full page, or a link) opens that client's panel.
  useEffect(() => { const u = new URLSearchParams(location.search); const c = u.get("c"); if (c) setSel(c); if (u.get("new") === "1") setEdit("new"); }, []);
  useEffect(() => {
    const u = new URL(location.href);
    if (sel) u.searchParams.set("c", sel); else u.searchParams.delete("c");
    history.replaceState(history.state, "", u);
  }, [sel]);

  const load = useCallback(async () => {
    if (!who) return;
    try { setList(await listClients(who, filter, q)); setLoadErr(""); } catch (e) { setLoadErr(navigator.onLine ? (e as Error).message : t("needNet")); }
  }, [who, filter, q, t]);
  useEffect(() => { const h = setTimeout(() => void load(), q ? 250 : 0); return () => clearTimeout(h); }, [load, q]);
  const openOne = useCallback(async (id: string) => {
    if (!who) return;
    try { setP(await getProfile(who, id)); } catch (e) { say((e as Error).message); setSel(null); }
  }, [who]);
  const close = useCallback(() => setSel(null), []);
  useEffect(() => { if (sel) void openOne(sel); else setP(null); }, [sel, openOne]);
  // Two clients with the same name: tell them apart by the last 4 digits (and the "Same name" tag).
  const dupes = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of list?.rows ?? []) if (r.name) n.set(r.name.toLowerCase(), (n.get(r.name.toLowerCase()) ?? 0) + 1);
    return n;
  }, [list]);

  if (err) return <main style={{ padding: 24 }}><p className="hint err">{err === "offline" ? t("needNet") : err}</p></main>;
  if (!who) return <div className="app" aria-busy="true" />;
  const desk = isDesk(who.role);
  const lost = list?.counts.lost ?? 0;
  const rows = list?.rows ?? [];
  const at = sel ? rows.findIndex((r) => r.id === sel) : -1;

  /** The grey line under a name: what matters now (here today, due back, lost, new), else usual service · staff. */
  const sub = (r: ClientRow): { text: string; dot: "" | "warn" | "ok" } => {
    const ago = daysSince(r.last_visit);
    const due = dueBack(r.gap_days, r.last_visit);
    if (ago === 0) return { text: [t("hereToday"), r.usual_staff].filter(Boolean).join(" · "), dot: "ok" };
    if (r.tag === "lost") return { text: t("lostDays", { n: ago ?? 0 }), dot: "warn" };
    if (due && due.inDays >= 0 && due.inDays <= 7) return { text: [due.inDays ? t("dueIn", { n: due.inDays }) : t("dueToday"), r.usual_staff].filter(Boolean).join(" · "), dot: "warn" };
    if (r.tag === "new" && r.last_visit) return { text: t("newOn", { date: date(r.last_visit) }), dot: "" };
    return { text: [r.usual_service, r.usual_staff].filter(Boolean).join(" · ") || (r.visits ? "" : t("noVisits")), dot: "" };
  };

  return (
    <div className={`app cl-app${sel ? " cpx-open" : ""}`}>
      {desk && <LeftMenu active="Clients" salonInitials={initials(who.salonName)} me={who.name[0]} />}
      <div className="col">
        <TopBar title={t("title")} fact={list ? list.counts.all : undefined} back={desk ? undefined : { href: "/t", label: t("back") }}
          action={desk ? <Button variant="primary" onClick={() => setEdit("new")} data-testid="client-new">{t("newClient")}</Button> : undefined}>
          <SyncPill />
        </TopBar>
        <OfflineBanner />
        {who.mode === "demo" && <div className="demo" style={{ margin: "12px 24px 0" }}>{t("demo")}</div>}
        <main className="cl-main cl3-main">
          <section className="cl-list cl2-list">
            <div className="cl2-listh">
              <input className="inp" type="search" aria-label={t("search")} placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} data-testid="client-search" />
              {desk && <div className="cl2-counts">
                {COUNTS.map(({ f, key }) => (
                  <button key={f} type="button" className={`stat ${filter === f ? "on" : ""}`} aria-pressed={filter === f} onClick={() => setFilter(f)} data-testid={`filter-${f}`}>
                    <span className={`v num ${f === "lost" && lost ? "cl2-warn" : ""}`}>{list ? list.counts[f] : "–"}</span><span className="cap">{t(key)}</span>
                  </button>))}
              </div>}
            </div>
            {desk && filter === "lost" && lost > 0 && <div className="cl-lostbar fade"><span style={{ flex: 1 }}>{t("lostBanner", { n: lost })}</span>
              <Button size="sm" disabled title={t("textsLater")}>{t("missYou")}</Button></div>}
            {loadErr && <div className="hint err" style={{ padding: "0 14px" }}>{loadErr}</div>}
            <div className="cl-rows">
              {list?.rows.map((r) => {
                const s = sub(r);
                const same = !!r.name && (dupes.get(r.name.toLowerCase()) ?? 0) > 1;
                return (
                  <button key={r.id} type="button" className={`cl-row ${sel === r.id ? "on" : ""}`} data-testid="client-row"
                    aria-current={sel === r.id ? "true" : undefined} onClick={() => setSel(r.id)}>
                    <span className="av">{initials(r.name)}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="cl2-rname">{r.name || `••${last4(r.phone)}`}</span>
                      {same && <span className="tag cl2-same" data-testid="same-name">{t("sameName")}</span>}
                      <span className="cap cl2-rsub">{s.text}</span>
                    </span>
                    <span className="cap num cl2-rid">{r.number ? <span>{t("clientNo", { n: r.number })}</span> : null}{r.phone ? <span>••{last4(r.phone)}</span> : null}</span>
                    <span className={`cl2-dot ${s.dot}`} aria-hidden="true" />
                  </button>
                );
              })}
              {list && !list.rows.length && <div className="cap" style={{ padding: 16 }}>{q ? t("noneFound") : t("none")}</div>}
            </div>
          </section>
        </main>
      </div>
      {sel && p && p.id === sel && <ClientPanel key={p.id} who={who} p={p} onClose={close} reload={() => void openOne(p.id)} say={say}
        onPrev={at > 0 ? () => setSel(rows[at - 1].id) : undefined} onNext={at >= 0 && at < rows.length - 1 ? () => setSel(rows[at + 1].id) : undefined} />}
      {edit && <EditDrawer who={who} p={edit === "edit" ? p : null} onClose={() => setEdit(null)} onSaved={(id) => { setEdit(null); say(t("saved")); void load(); setSel(id); void openOne(id); }} />}
      {toast && <Toast>{toast}</Toast>}
    </div>
  );
}
