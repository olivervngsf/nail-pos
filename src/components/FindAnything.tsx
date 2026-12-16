"use client";
// Find anything (design "Twenty CRM ideas" frame D, Dec 13): Ctrl/⌘ K (or the search button in the top bar) on any
// desk screen opens one box: Clients (from the salon's list), Tickets + bookings (from this device, works offline),
// Do something (go to a screen, new ticket / book for the client found). ↑↓ move · Enter open · Esc close.
// Rules in src/lib/find.ts.
import { withFrom } from "@/lib/flowBack";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { NEW_FOR, last4, listClients, useWho, type ClientRow, type Who } from "@/lib/clients";
import { allTickets } from "@/lib/checkout/store";
import { totals } from "@/lib/checkout/ticket";
import { allAppts } from "@/lib/booking/appts";
import { FIND_EVENT, hiParts, initials2, isDeskPath, matchCmds, matchesThing, setFindOn } from "@/lib/find";

const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
type Item = { id: string; group: "clients" | "things" | "do"; icon: ReactNode; iconTone?: "here"; label: ReactNode; sub?: ReactNode; right?: ReactNode; go: () => void };

export default function FindAnything() {
  const path = usePathname() ?? "";
  const desk = isDeskPath(path);
  const [open, setOpen] = useState(false);
  useEffect(() => { setFindOn(desk); return () => setFindOn(false); }, [desk]);
  useEffect(() => {
    if (!desk) return;
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    const show = () => setOpen(true);
    window.addEventListener("keydown", key); window.addEventListener(FIND_EVENT, show);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener(FIND_EVENT, show); };
  }, [desk]);
  useEffect(() => setOpen(false), [path]);
  if (!desk || !open) return null;
  return <FindBox onClose={() => setOpen(false)} />;
}

function FindBox({ onClose }: { onClose: () => void }) {
  const { who } = useWho();
  if (!who) return null;
  return <Box who={who} onClose={onClose} />;
}

function Box({ who, onClose }: { who: Who; onClose: () => void }) {
  const t = useTranslations("find");
  const tc = useTranslations("cancel");
  const f = useFormatter();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);
  useEffect(() => { back.current = document.activeElement as HTMLElement; input.current?.focus(); return () => back.current?.focus?.(); }, []);
  useEffect(() => {
    if (!q.trim()) { setClients([]); return; }
    let live = true;
    const h = setTimeout(() => { listClients(who, "all", q.trim()).then((l) => { if (live) setClients(l.rows.slice(0, 4)); }).catch(() => { if (live) setClients([]); }); }, 150);
    return () => { live = false; clearTimeout(h); };
  }, [q, who]);
  useEffect(() => setAt(0), [q]);

  const go = useCallback((href: string, before?: () => void) => { before?.(); onClose(); router.push(href); }, [onClose, router]);
  const hi = (s: string) => hiParts(s, /^#?\d+$/.test(q.trim()) ? "" : q).map(([p, b], i) => (b ? <b key={i}>{p}</b> : <Fragment key={i}>{p}</Fragment>));
  const time = (iso: string) => f.dateTime(new Date(iso), { hour: "numeric", minute: "2-digit" });
  const dayTime = (iso: string) => f.dateTime(new Date(iso), { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    const now = Date.now(), today = new Date().toDateString();
    const appts = allAppts().filter((a) => a.salonId === who.salonId && a.client && a.status !== "blocked");
    for (const c of clients) {
      const here = appts.find((a) => (a.client?.id === c.id || (!!c.phone && a.client?.phone === c.phone)) && a.status === "arrived" && new Date(a.start).toDateString() === today);
      const facts = [c.number ? `#${c.number}` : "", c.phone ? `••${last4(c.phone)}` : "", here ? t("hereNow") : c.last_visit ? t("lastVisit", { date: f.dateTime(new Date(c.last_visit), { month: "short", day: "numeric" }) }) : ""].filter(Boolean).join(" · ");
      out.push({ id: `c:${c.id}`, group: "clients", icon: initials2(c.name || "?"), iconTone: here ? "here" : undefined, label: hi(c.name || `••${last4(c.phone)}`), sub: facts,
        go: () => go(`/clients?c=${c.id}`) });
    }
    if (q.trim()) {
      const tks = allTickets().filter((x) => x.salonId === who.salonId && matchesThing(q, x.client?.name, x.number))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
      for (const x of tks) {
        const tot = totals(x).total;
        const how = x.payment?.method === "cash" ? t("cash") : x.payment?.method === "pay_link" ? t("link") : t("card");
        const sub = x.status === "open" ? t("openSince", { time: time(x.createdAt) }) : x.status === "refunded" ? `${usd(tot)} · ${t("refunded")}` : x.status === "voided" ? tc("doneTitle") : `${usd(tot)} · ${t("paidBy", { how })} · ${time(x.payment?.at ?? x.createdAt)}`;
        out.push({ id: `t:${x.id}`, group: "things", icon: "#", label: <>{t("ticketNo", { n: x.number ?? "—" })}{x.client?.name && <> · {hi(x.client.name)}</>}</>, sub, go: () => go(withFrom(`/checkout/${x.id}`)) });
      }
      const bks = appts.filter((a) => matchesThing(q, a.client?.name) && new Date(a.end).getTime() > now - 86400000 && !["canceled", "no_show", "walked_out"].includes(a.status))
        .sort((a, b) => a.start.localeCompare(b.start)).slice(0, 3);
      for (const a of bks) {
        const d = a.start.slice(0, 10);
        out.push({ id: `b:${a.id}`, group: "things", icon: "B", label: <>{hi(a.client!.name)} · {dayTime(a.start)}</>, sub: a.services.map((s) => s.name).join(", "),
          go: () => go(`/calendar?view=day&d=${new Date(a.start).toLocaleDateString("en-CA") || d}`) });
      }
    }
    const top = clients[0];
    if (top) {
      const name = top.name || `••${last4(top.phone)}`;
      out.push({ id: "do:ticket", group: "do", icon: "+", label: t.rich("newTicketFor", { n: () => <>{hi(name)}</> }), right: <span className="tag">N</span>,
        go: () => go("/checkout?new=1", () => { try { sessionStorage.setItem(NEW_FOR, JSON.stringify({ id: top.id, phone: top.phone ?? "", name: top.name })); } catch { /* private mode */ } }) });
      out.push({ id: "do:book", group: "do", icon: "B", label: t.rich("bookAgain", { n: () => <>{hi(name)}</> }), go: () => go(`/calendar?view=day&d=${new Date().toLocaleDateString("en-CA")}`) });
    }
    for (const c of matchCmds(q, who.role, (k) => t(`cmd.${k}`))) {
      const who2 = c.roles && c.roles.length < 3 ? (c.roles.length === 1 ? t("ownerOnly") : t("ownerManager")) : undefined;
      out.push({ id: `cmd:${c.key}`, group: "do", icon: c.key === "payouts" ? "$" : c.key.startsWith("new") ? "+" : "›", label: hi(t(`cmd.${c.key}`)), right: who2 && <span className="cap">{who2}</span>, go: () => go(c.href) });
    }
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, q, who, t]);

  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${at}"]`)?.scrollIntoView({ block: "nearest" }); }, [at]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(items.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); items[at]?.go(); }
    else if (e.key.toLowerCase() === "n" && (e.metaKey || e.ctrlKey) && items.find((x) => x.id === "do:ticket")) { e.preventDefault(); items.find((x) => x.id === "do:ticket")!.go(); }
  };
  const heads = { clients: t("hClients"), things: t("hThings"), do: t("hDo") };

  return (
    <div className="fa-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="fa-box popin" role="dialog" aria-modal="true" aria-label={t("title")} onKeyDown={onKey} data-testid="find-box">
        <div className="fa-in">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("title")} placeholder={t("ph")} role="combobox" aria-expanded="true"
            aria-controls="fa-list" aria-activedescendant={items[at] ? `fa-${at}` : undefined} autoComplete="off" spellCheck={false} data-testid="find-input" />
          <button type="button" className="tag fa-esc" onClick={onClose}>Esc</button>
        </div>
        <div className="fa-list" id="fa-list" role="listbox" ref={list}>
          {items.map((it, i) => (
            <Fragment key={it.id}>
              {(i === 0 || items[i - 1].group !== it.group) && <div className="fa-h" role="presentation">{heads[it.group]}</div>}
              <button type="button" id={`fa-${i}`} data-i={i} role="option" aria-selected={i === at} className={`fa-r${i === at ? " on" : ""}`}
                onMouseMove={() => setAt(i)} onClick={() => it.go()} data-testid="find-item">
                <span className={`fa-ic${it.iconTone ? " here" : ""}`} aria-hidden="true">{it.icon}</span>
                <span className="fa-t">{it.label}{it.sub && <span className="cap"> {it.sub}</span>}</span>
                {i === at ? <span className="cap fa-enter">{t("enter")} ↵</span> : it.right}
              </button>
            </Fragment>
          ))}
          {q.trim() && !items.length && <div className="fa-none cap">{t("none")}</div>}
        </div>
        <div className="fa-foot cap"><span>↑↓ {t("move")}</span><span>Enter {t("open")}</span><span className="fa-try">{t("try")}</span></div>
      </div>
    </div>
  );
}
