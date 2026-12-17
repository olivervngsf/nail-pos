"use client";
// Founder Admin · Salons · "Today" (Dec 17, Oliver picked A + H): one summary line, then one to-do per salon (the most
// urgent thing) with ONE verb button. Tick = done for today (admin_handle, per salon + kind + day): the row stays struck
// "Done 9:12 AM · Oliver" until tomorrow. Salons still setting up sit on one quiet line (setting up is normal, not a problem).
import Link from "next/link";
import { Button } from "@/components/kit";
import StatusIcon from "@/components/StatusIcon";
import { brief, stageMeta, stageOf, today, type Todo } from "@/lib/admin/today";
import type { SalonFacts } from "@/lib/admin/health";
import type { Admin } from "../shell";

type Invite = { salon_id: string; code: string | null; owner_name: string | null };
type Run = (fn: string, args: Record<string, unknown>, done: string) => Promise<boolean>;
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export function TodayList({ admin, invites, copy, inviteText, run, newCode, onCheckin, onOpen }: {
  admin: Admin; invites: Invite[]; copy: (t: string) => void; inviteText: (owner: string, salon: string, code: string) => string;
  run: Run; newCode: (s: SalonFacts) => Promise<void>; onCheckin: (s: SalonFacts) => void; onOpen: (salonId: string) => void;
}) {
  const o = admin.data!;
  const t = today(o);
  const salon = (id: string) => o.salons.find((s) => s.salon_id === id)!;
  const settingUp = o.salons.filter((s) => { const st = stageOf(s); return st === "invited" || st === "setup"; });

  const tick = async (x: Todo) => {
    if (x.kind === "need" && admin.gate === "live" && !(await run("admin_need_done", { p_salon: x.salon_id }, "Marked done"))) return;
    await admin.handle(x.salon_id, x.kind);
  };
  const act = (x: Todo, main: boolean) => {
    const s = salon(x.salon_id);
    const cls = `btn sm${main ? " primary" : ""}`;
    const tid = { "data-testid": "todo-act" };
    if ((x.act === "call" || x.act === "text") && s.owner_phone) return <a className={cls} href={`${x.act === "call" ? "tel" : "sms"}:${s.owner_phone}`} {...tid}>{x.verb}</a>;
    if (x.act === "checkin") return <Button size="sm" variant={main ? "primary" : undefined} onClick={() => onCheckin(s)} {...tid}>{x.verb}</Button>;
    if (x.act === "need") return <Button size="sm" variant={main ? "primary" : undefined} onClick={() => void tick(x)} {...tid}>{x.verb}</Button>;
    if (x.act === "newcode") {
      const inv = invites.find((i) => i.salon_id === s.salon_id)?.code;
      return inv
        ? <Button size="sm" variant={main ? "primary" : undefined} onClick={() => copy(inviteText(s.owner_name ?? "", s.salon_name, inv))} {...tid}>Copy invite</Button>
        : <Button size="sm" variant={main ? "primary" : undefined} onClick={() => void newCode(s)} {...tid}>{x.verb}</Button>;
    }
    return <Link className={cls} href={`/admin/salons/${s.salon_id}${x.tab ? `?tab=${x.tab}` : ""}`} {...tid}>{x.act === "open" ? x.verb : "Open salon"}</Link>;
  };

  return (
    <section className="group ap-today" data-testid="today" aria-labelledby="ap-today-h">
      <div className="ap-today-h">
        <h2 className="h2" id="ap-today-h">Today</h2>
        <p className="ap-brief" data-testid="brief">{brief(o, t)}</p>
      </div>
      {t.open.length === 0 && t.done.length === 0 && (
        <div className="ap-empty"><span className="cap">Every salon is fine. Nothing to do.</span>
          <Button size="sm" onClick={() => document.querySelector("[data-testid=salon-list]")?.scrollIntoView({ behavior: "smooth" })}>See all salons</Button></div>
      )}
      {(t.open.length > 0 || t.done.length > 0) && (
        <ul className="ap-todos">
          {t.open.map((x, i) => (
            <li key={`${x.salon_id}:${x.kind}`} className="ap-todo" data-testid="todo" data-kind={x.kind} data-level={x.level}>
              <button type="button" role="checkbox" aria-checked={false} className="ap-tick" aria-label={`Done: ${x.salon} · ${x.title}`}
                title="Mark done for today" onClick={() => void tick(x)} data-testid="todo-tick" />
              <StatusIcon tone={x.level} size={16} />
              <button type="button" className="ap-todo-t" onClick={() => onOpen(x.salon_id)} data-testid="todo-open">
                <span className="ap-todo-l"><b>{x.salon}</b> · {x.title}</span>
                <span className="cap">{x.why}</span>
              </button>
              {act(x, i === 0)}
            </li>
          ))}
          {t.done.map((d) => (
            <li key={`d:${d.salon_id}:${d.kind}`} className="ap-todo is-done" data-testid="todo-done">
              <span className="ap-tick on" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
              </span>
              <span className="ap-todo-t">
                <s className="ap-todo-l">{d.salon} · {d.title}</s>
                <span className="cap">Done {clock(d.at)}{d.by ? ` · ${d.by}` : ""}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {settingUp.length > 0 && (
        <div className="ap-setup" data-testid="setting-up">
          <span className="cap">Setting up</span>
          {settingUp.map((s) => {
            const st = stageMeta(s, o.now);
            return <Button key={s.salon_id} size="sm" onClick={() => onOpen(s.salon_id)}>{s.salon_name}<span className="cap"> · {st.sub || st.label}</span></Button>;
          })}
        </div>
      )}
    </section>
  );
}
