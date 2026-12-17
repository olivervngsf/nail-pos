"use client";
// Founder Admin · Ctrl/⌘ K (or the search button in the top bar): one box to jump to a salon (opens its side panel on
// Salons) or an admin page. Same look as the desk's Find anything (.fa-*). ↑↓ move · Enter open · Esc close. Rules: src/lib/admin/find.ts.
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { adminFind } from "@/lib/admin/find";
import type { SalonFacts } from "@/lib/admin/health";

const ini = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
export const ADMIN_FIND_EVENT = "nailpos:adminfind";

export function useAdminFind() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    const show = () => setOpen(true);
    window.addEventListener("keydown", key); window.addEventListener(ADMIN_FIND_EVENT, show);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener(ADMIN_FIND_EVENT, show); };
  }, []);
  return [open, setOpen] as const;
}

export function FindButton() {
  return (
    <button type="button" className="btn sm ad-find-btn" aria-label="Find a salon (Ctrl K)" title="Find a salon · Ctrl K"
      onClick={() => window.dispatchEvent(new Event(ADMIN_FIND_EVENT))} data-testid="admin-find-open">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
      <span className="ad-find-word">Find</span><kbd className="ad-kbd">⌘K</kbd>
    </button>
  );
}

export function AdminFind({ salons, onClose }: { salons: SalonFacts[]; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLElement | null>(null);
  useEffect(() => { back.current = document.activeElement as HTMLElement; input.current?.focus(); return () => back.current?.focus?.(); }, []);
  const hits = useMemo(() => adminFind(q, salons), [q, salons]);
  useEffect(() => setAt(0), [q]);
  const go = (i: number) => {
    const h = hits[i]; if (!h) return;
    onClose();
    router.push(h.kind === "salon" ? `/admin/salons?s=${h.id}` : h.href);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(a + 1, hits.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); go(at); }
  };
  return (
    <div className="fa-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="fa-box popin" role="dialog" aria-modal="true" aria-label="Find a salon" onKeyDown={onKey} data-testid="admin-find">
        <div className="fa-in">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a salon" placeholder="Salon, owner, phone last 4, or a page" role="combobox" aria-expanded="true"
            aria-controls="afa-list" aria-activedescendant={hits[at] ? `afa-${at}` : undefined} autoComplete="off" spellCheck={false} data-testid="admin-find-input" />
          <button type="button" className="tag fa-esc" onClick={onClose}>Esc</button>
        </div>
        <div className="fa-list" id="afa-list" role="listbox">
          {hits.map((h, i) => (
            <Fragment key={h.kind === "salon" ? h.id : h.href}>
              {(i === 0 || hits[i - 1].kind !== h.kind) && <div className="fa-h" role="presentation">{h.kind === "salon" ? (q.trim() ? "Salons" : "All salons") : "Go to"}</div>}
              <button type="button" id={`afa-${i}`} role="option" aria-selected={i === at} className={`fa-r${i === at ? " on" : ""}`}
                onMouseMove={() => setAt(i)} onClick={() => go(i)} data-testid="admin-find-item">
                <span className="fa-ic" aria-hidden="true">{h.kind === "salon" ? ini(h.name) : "›"}</span>
                <span className="fa-t">{h.name}<span className="cap"> {h.sub}</span></span>
                {i === at && <span className="cap fa-enter">Open ↵</span>}
              </button>
            </Fragment>
          ))}
          {q.trim() && !hits.length && <div className="fa-none cap">No salon or page matches “{q.trim()}”.</div>}
        </div>
        <div className="fa-foot cap"><span>↑↓ move</span><span>Enter open</span><span className="fa-try">Try a salon name or 4 phone digits</span></div>
      </div>
    </div>
  );
}
