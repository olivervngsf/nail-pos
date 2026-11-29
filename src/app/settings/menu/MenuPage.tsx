"use client";
// Settings → Service menu (Nov 25; redesign Nov 29, board "Service Menu Redesign", Oliver picked A).
// Everything stays INSIDE the Settings window (never a drawer over the app):
// - Computers (1180px+): list on the left, the picked service on the right (Undo · Save at the top of that panel).
// - Tablets + phones: tap a row → the service on its own page in the window (‹ Service menu · Save), back to the list after.
// Group chips = one clean row that scrolls sideways (tap = jump to that group). Group headers on one line: name · count · + Add.
// Remove hides it (never deleted, old tickets keep it). Owner/manager only (menu_service_save / menu_service_remove, logged).
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Banner, Button, Switch, Toast } from "@/components/kit";
import { useLang } from "@/components/AppProviders";
import { rpc } from "@/lib/auth";
import { fmtPrice } from "@/lib/onboarding/data";
import { groupMenu, itemProblem, menuCodes, sampleInfo, type MenuItem, type SalonInfo } from "@/lib/salonInfo";
import SettingsShell, { type Access } from "../SettingsShell";

const blank = (cat = ""): MenuItem => ({ id: "", cat, name: "", minutes: 30, cents: 0, from: false, online: true });
const SPLIT = "(min-width: 1180px)";
const NEW_GROUP = "__new__";

function useSplit() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(SPLIT);
    const on = () => setWide(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

export default function MenuPage() {
  const t = useTranslations("settings");
  const [adding, setAdding] = useState(0);
  return (
    <SettingsShell title={t("nav.menu")}
      actions={<Button variant="primary" className="mn-add" onClick={() => setAdding((n) => n + 1)} data-testid="menu-add" aria-label={t("menuAdd")}>
        <span aria-hidden>+</span><span className="mn-add-t"> {t("menuAdd")}</span></Button>}>
      {(a) => <Menu a={a} adding={adding} />}
    </SettingsShell>
  );
}

function Menu({ a, adding }: { a: Access; adding: number }) {
  const { lang } = useLang();
  const L = (en: string, vi: string) => (lang === "vi" ? vi : en);
  const wide = useSplit();
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [edit, setEdit] = useState<MenuItem | null>(null);
  const [dirty, setDirty] = useState(false);
  const [q, setQ] = useState("");
  const [jump, setJump] = useState("");
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2500); };

  const reload = () => {
    if (a.demo) { setMenu((m) => m ?? sampleInfo().services); return; }
    void rpc<SalonInfo>("salon_info_get", { p_salon: a.salonId }).then((r) => setMenu(r.services ?? [])).catch((e: Error) => setErr(e.message));
  };
  useEffect(reload, [a.demo, a.salonId]);
  // Open a service (or a new one). Unsaved changes are never dropped silently.
  const open = (m: MenuItem) => {
    if (dirty && edit && !window.confirm(L("Leave without saving?", "Rời đi mà không lưu?"))) return;
    setDirty(false); setEdit(m);
  };
  useEffect(() => { if (adding) open(blank()); }, [adding]); // eslint-disable-line react-hooks/exhaustive-deps
  // Computers: the panel is never empty; the first service is picked.
  useEffect(() => { if (wide && !edit && menu?.length) setEdit(menu[0]); }, [wide, edit, menu]);

  if (!menu) return <div className="card pad" aria-busy="true">{err || L("Loading…", "Đang tải…")}</div>;
  const codes = menuCodes(menu); // shortcut words from the menu as it is now ("G3"); search finds them too
  const needle = q.trim().toLowerCase();
  const shown = needle ? menu.filter((m) => `${m.name} ${m.cat}`.toLowerCase().includes(needle) || codes.get(m.id)?.toLowerCase() === needle) : menu;
  const groups = groupMenu(shown);
  const allGroups = groupMenu(menu).map(([c]) => c);
  const offline = menu.filter((m) => !m.online).length;
  const paging = !wide && !!edit; // tablet/phone: the service is its own page

  const onSaved = (it: MenuItem, removed?: boolean) => {
    setMenu((m) => removed ? (m ?? []).filter((x) => x.id !== it.id) : (m ?? []).some((x) => x.id === it.id) ? (m ?? []).map((x) => (x.id === it.id ? it : x)) : [...(m ?? []), it]);
    setDirty(false);
    setEdit(wide && !removed ? it : null);
    say(removed ? L("Removed from the menu", "Đã gỡ khỏi bảng dịch vụ") : L("Saved", "Đã lưu"));
  };
  const goGroup = (cat: string) => {
    setJump(cat);
    listRef.current?.querySelector(`[data-cat="${CSS.escape(cat)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const list = (
    <div className="mn-list" ref={listRef}>
      <div className="mn-top">
        <label className="mn-find">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input type="search" placeholder={L("Find a service", "Tìm dịch vụ")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={L("Find a service", "Tìm dịch vụ")} data-testid="menu-find" />
        </label>
        {!q.trim() && groups.length > 1 && (
          <div className="mn-chips" role="group" aria-label={L("Groups", "Nhóm")} data-testid="menu-chips">
            {groups.map(([cat]) => <button key={cat} type="button" className={`chip${jump === cat ? " on" : ""}`} onClick={() => goGroup(cat)}>{cat}</button>)}
          </div>
        )}
        <span className="cap mn-count">
          {L(`${menu.length} services`, `${menu.length} dịch vụ`)}
          {offline > 0 && L(` · ${offline} not on the booking page`, ` · ${offline} không đặt online`)}
        </span>
      </div>
      {groups.map(([cat, items]) => (
        <section key={cat} className="mn-group" data-cat={cat}>
          <div className="mn-gh">
            <span className="mn-gn">{cat}</span>
            <span className="cap">· {items.length}</span>
            <button type="button" className="btn ghost sm mn-gadd" onClick={() => open(blank(cat))} data-testid="menu-group-add">+ {L("Add", "Thêm")}</button>
          </div>
          <div className="group">
            {items.map((m) => (
              <button key={m.id} type="button" className={`opt set-row mn-row${wide && edit?.id === m.id ? " on" : ""}`} aria-current={wide && edit?.id === m.id ? "true" : undefined}
                onClick={() => open(m)} data-testid="menu-row">
                <span className="mn-code" data-testid="menu-code">{codes.get(m.id)}</span>
                <span className="g mn-rt">
                  <b>{m.name}</b>
                  <span className="cap mn-meta">{m.minutes} min{!m.online && <span className="mn-off">{L("Not online", "Không online")}</span>}</span>
                </span>
                <b className="si-price">{fmtPrice({ priceCents: m.cents, priceFrom: m.from })}</b>
                <span className="cap" aria-hidden>›</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {!groups.length && <div className="card pad cap">{L("No service matches.", "Không có dịch vụ nào khớp.")}</div>}
      {a.demo && <div className="demo">{L("Test version: changes stay on this screen.", "Bản thử: thay đổi chỉ ở màn hình này.")}</div>}
    </div>
  );

  return (
    <div className={`mn${wide ? " is-split" : ""}${paging ? " is-paging" : ""}`} data-testid="menu-page">
      {!paging && list}
      {edit && <EditService key={edit.id || `new-${adding}-${edit.cat}`} a={a} item={edit} menu={menu} groups={allGroups} L={L} wide={wide}
        onDirty={setDirty} onBack={() => { if (!dirty || window.confirm(L("Leave without saving?", "Rời đi mà không lưu?"))) { setDirty(false); setEdit(null); } }}
        onSaved={onSaved} />}
      {err && <Banner tone="bad" onClose={() => setErr("")}>{err}</Banner>}
      {toast && <Toast>{toast}</Toast>}
    </div>
  );
}

function EditService({ a, item, menu, groups, L, wide, onDirty, onBack, onSaved }: {
  a: Access; item: MenuItem; menu: MenuItem[]; groups: string[]; L: (en: string, vi: string) => string; wide: boolean;
  onDirty: (d: boolean) => void; onBack: () => void; onSaved: (it: MenuItem, removed?: boolean) => void;
}) {
  const startPrice = item.id ? (item.cents / 100).toFixed(item.cents % 100 ? 2 : 0) : "";
  const [it, setIt] = useState(item);
  const [price, setPrice] = useState(startPrice);
  const [newGroup, setNewGroup] = useState(!item.cat && !groups.length);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sure, setSure] = useState(false);
  const cents = Math.round(Number(price || "x") * 100);
  const cur = { ...it, cents: Number.isFinite(cents) ? cents : -1 };
  const problem = itemProblem(cur, menu);
  const dirty = !item.id || price !== startPrice || it.name !== item.name || it.cat !== item.cat || it.minutes !== item.minutes || it.from !== item.from || it.online !== item.online;
  useEffect(() => { onDirty(dirty && !!(it.name || price)); }, [dirty, it.name, price]); // eslint-disable-line react-hooks/exhaustive-deps
  const msg: Record<string, string> = {
    name: L("Name needed", "Cần tên dịch vụ"), minutes: L("Minutes 5 to 600", "Từ 5 đến 600 phút"),
    price: L("Price needed", "Cần giá"), dup: L("Already on the menu", "Đã có trong bảng dịch vụ"),
  };
  const bump = (d: number) => { const n = Math.max(0, Math.round((Number(price) || 0) + d)); setPrice(String(n)); };
  const undo = () => { setIt(item); setPrice(startPrice); setSure(false); setErr(""); };

  const save = async () => {
    setErr(""); setBusy(true);
    try {
      const id = a.demo ? (it.id || `sample-${Date.now()}`)
        : await rpc<string>("menu_service_save", { p_salon: a.salonId, p: { id: it.id || null, cat: it.cat, name: it.name.trim(), minutes: it.minutes, cents: cur.cents, from: it.from, online: it.online } });
      onSaved({ ...cur, id, name: it.name.trim(), cat: it.cat.trim() || "Other" });
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const remove = async () => {
    setErr(""); setBusy(true);
    try { if (!a.demo) await rpc("menu_service_remove", { p_salon: a.salonId, p_id: it.id }); onSaved(it, true); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  return (
    <section className="mn-edit" aria-label={it.id ? L("Change service", "Sửa dịch vụ") : L("Add a service", "Thêm dịch vụ")} data-testid="menu-edit">
      <div className="mn-eh">
        {!wide && <button type="button" className="btn ghost sm mn-back" onClick={onBack} data-testid="menu-back">‹ {L("Service menu", "Bảng dịch vụ")}</button>}
        {wide && <b className="mn-et">{it.id ? L("Change service", "Sửa dịch vụ") : L("New service", "Dịch vụ mới")}</b>}
        <span style={{ flex: 1 }} />
        {it.id && dirty && <button type="button" className="set-undo" onClick={undo} disabled={busy}>{L("Undo", "Hoàn tác")}</button>}
        {!it.id && wide && <button type="button" className="set-undo" onClick={onBack} disabled={busy}>{L("Cancel", "Huỷ")}</button>}
        <Button variant="primary" size="sm" onClick={() => void save()} disabled={!dirty || !!problem || busy} data-testid="menu-save">
          {busy ? L("Saving…", "Đang lưu…") : `✓ ${L("Save", "Lưu")}`}</Button>
      </div>

      <div className="mn-eb">
        <div>
          <label className="lbl" htmlFor="ms-name">{L("Service name", "Tên dịch vụ")}</label>
          <input id="ms-name" className="inp" value={it.name} maxLength={80} autoFocus={!it.id} onChange={(e) => setIt({ ...it, name: e.target.value })} data-testid="ms-name" />
        </div>
        <div>
          <label className="lbl" htmlFor="ms-cat">{L("Group", "Nhóm")}</label>
          {newGroup ? (
            <div className="mn-newg">
              <input id="ms-cat" className="inp" value={it.cat} maxLength={40} autoFocus placeholder={L("New group name", "Tên nhóm mới")} onChange={(e) => setIt({ ...it, cat: e.target.value })} data-testid="ms-cat-new" />
              {groups.length > 0 && <Button variant="ghost" size="sm" onClick={() => { setNewGroup(false); setIt({ ...it, cat: item.cat || groups[0] }); }}>{L("Pick one", "Chọn có sẵn")}</Button>}
            </div>
          ) : (
            <select id="ms-cat" className="inp" value={it.cat || ""} data-testid="ms-cat"
              onChange={(e) => { if (e.target.value === NEW_GROUP) { setNewGroup(true); setIt({ ...it, cat: "" }); } else setIt({ ...it, cat: e.target.value }); }}>
              {!it.cat && <option value="" disabled>{L("Pick a group", "Chọn nhóm")}</option>}
              {groups.map((g) => <option key={g} value={g}>{g}</option>)}
              <option value={NEW_GROUP}>{L("+ New group…", "+ Nhóm mới…")}</option>
            </select>
          )}
        </div>

        <div className="group mn-nums">
          <div className="mn-num">
            <label htmlFor="ms-price">{L("Price", "Giá")}</label>
            <button type="button" className="btn mn-pm" aria-label={L("One dollar less", "Bớt 1 đô")} onClick={() => bump(-1)} disabled={!price || Number(price) <= 0}>−</button>
            <span className="mn-val"><span aria-hidden>$</span><input id="ms-price" inputMode="decimal" value={price} placeholder="35"
              onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))} data-testid="ms-price" /></span>
            <button type="button" className="btn mn-pm" aria-label={L("One dollar more", "Thêm 1 đô")} onClick={() => bump(1)}>+</button>
          </div>
          <div className="mn-num">
            <label htmlFor="ms-min">{L("Minutes", "Phút")}</label>
            <button type="button" className="btn mn-pm" aria-label={L("5 minutes less", "Bớt 5 phút")} onClick={() => setIt({ ...it, minutes: Math.max(5, (it.minutes || 0) - 5) })} disabled={it.minutes <= 5}>−</button>
            <span className="mn-val"><input id="ms-min" inputMode="numeric" value={it.minutes || ""} onChange={(e) => setIt({ ...it, minutes: Number(e.target.value.replace(/\D/g, "")) })} data-testid="ms-min" /></span>
            <button type="button" className="btn mn-pm" aria-label={L("5 minutes more", "Thêm 5 phút")} onClick={() => setIt({ ...it, minutes: Math.min(600, (it.minutes || 0) + 5) })} disabled={it.minutes >= 600}>+</button>
          </div>
        </div>

        <div className="group">
          <div className="row s mn-sw">
            <span className="g" style={{ flex: 1 }}><b>{L("\"From\" price", "Giá \"từ\"")}</b><span className="cap">{L(`Shows $${price || "35"}+; the desk sets the final price.`, `Hiện $${price || "35"}+; quầy chốt giá cuối.`)}</span></span>
            <Switch on={it.from} onChange={(from) => setIt({ ...it, from })} label={L("From price", "Giá từ")} />
          </div>
          <div className="row s mn-sw">
            <span className="g" style={{ flex: 1 }}><b>{L("On the booking page", "Trên trang đặt hẹn")}</b><span className="cap">{L("Clients can book it online.", "Khách đặt online được.")}</span></span>
            <Switch on={it.online} onChange={(online) => setIt({ ...it, online })} label={L("On the booking page", "Trên trang đặt hẹn")} />
          </div>
        </div>

        {problem && (it.name || price) && <div className="hint err" data-testid="ms-problem">{msg[problem]}</div>}
        {err && <Banner tone="bad" onClose={() => setErr("")}>{err}</Banner>}

        {it.id && (
          <div className="mn-rm">
            {sure ? <>
              <div className="note">{L("Removed services leave the menu. Old tickets keep them.", "Dịch vụ đã gỡ rời khỏi bảng. Phiếu cũ vẫn giữ.")}</div>
              <div className="mn-rm-b">
                <Button onClick={() => setSure(false)} disabled={busy}>{L("Keep it", "Giữ lại")}</Button>
                <Button className="si-danger" onClick={() => void remove()} disabled={busy} data-testid="menu-remove-yes">{L("Yes, remove", "Gỡ")}</Button>
              </div>
            </> : <>
              <Button variant="ghost" className="si-danger mn-rm-btn" onClick={() => setSure(true)} disabled={busy} data-testid="menu-remove">{L("Remove from menu", "Gỡ khỏi bảng dịch vụ")}</Button>
              <span className="cap">{L("Old tickets keep it. You can add it back any time.", "Phiếu cũ vẫn giữ. Thêm lại lúc nào cũng được.")}</span>
            </>}
          </div>
        )}
      </div>
    </section>
  );
}
