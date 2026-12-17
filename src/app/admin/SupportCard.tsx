"use client";
// Founder Admin · support access for ONE salon (Dec 17, Oliver: "Yes" to support in the side panel). Same rules as
// Admin → Support: only open when the owner turned on Settings → Support (24h, logged). On = time left + Open their
// screens + End now; off = "Ask <owner> for 24h access" (text). Used by the Salons side panel and the salon page.
// Data: admin_support_on() (all salons with support on now), support_end(salon). One fetch shared by every card.
import { useCallback, useEffect, useState } from "react";
import { rpc } from "@/lib/auth";
import { Button } from "@/components/kit";
import StatusIcon from "@/components/StatusIcon";
import { openSupport } from "@/components/SupportBanner";
import type { Admin } from "./shell";

export type SupportOn = { salon_id: string; salon_name: string; until: string; since: string; reason: string };

let cache: { at: number; list: SupportOn[] } | null = null;
const subs = new Set<(l: SupportOn[]) => void>();
const put = (list: SupportOn[]) => { cache = { at: Date.now(), list }; subs.forEach((f) => f(list)); };

/** Salons with support on now. Demo = Happy Nails (sample) has it on for 20h. */
export function useSupportOn(admin: Admin) {
  const [list, setList] = useState<SupportOn[]>(cache?.list ?? []);
  const load = useCallback(async (force = false) => {
    if (admin.gate === "demo") {
      if (!cache) put([{ salon_id: "s-happy", salon_name: "Happy Nails", since: new Date().toISOString(),
        until: new Date(Date.now() + 20 * 36e5).toISOString(), reason: "Card reader won't connect" }]);
      return;
    }
    if (admin.gate !== "live") return;
    if (!force && cache && Date.now() - cache.at < 30_000) return;
    put(await rpc<SupportOn[]>("admin_support_on").catch(() => cache?.list ?? []));
  }, [admin.gate]);
  useEffect(() => {
    subs.add(setList);
    void load();
    return () => { subs.delete(setList); };
  }, [load]);
  return { list, load, set: put };
}

/** "19h 40 min left" (no space before h, house rule). */
export function timeLeft(until: string, now = Date.now()) {
  const min = Math.max(0, Math.round((new Date(until).getTime() - now) / 60_000));
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}h${m ? ` ${m} min` : ""} left` : `${m} min left`;
}

export function SupportCard({ admin, salon }: {
  admin: Admin; salon: { salon_id: string; salon_name: string; owner_name?: string | null; owner_phone?: string | null; owner_joined?: boolean | null };
}) {
  const { list, load, set } = useSupportOn(admin);
  const on = list.find((x) => x.salon_id === salon.salon_id);
  const first = salon.owner_name?.split(" ")[0] ?? "the owner";
  const ask = `Hi ${first}, this is PolishOS support. To let us look at your screens for 24h, open Settings → Support and tap Turn on. You can end it any time.`;

  const open = () => {
    if (!on) return;
    if (admin.gate === "demo") return admin.say("Test version: opens the salon's screens when you sign in as an admin");
    openSupport({ salonId: on.salon_id, name: on.salon_name, until: on.until }); location.href = "/today";
  };
  const end = async () => {
    if (!on) return;
    if (admin.gate === "demo") { set(list.filter((x) => x.salon_id !== on.salon_id)); return admin.say(`Support ended · ${on.salon_name}`); }
    try { await rpc("support_end", { p_salon: on.salon_id }); admin.say(`Support ended · ${on.salon_name}`); await load(true); }
    catch (e) { admin.say((e as Error).message); }
  };

  return (
    <section className="ap-sup" data-testid="support-card" data-on={on ? "1" : "0"}>
      <div className="ap-sup-h">
        <span className="ap-sup-t">Support access</span>
        <span className="ap-sup-s" data-testid="support-state">
          <StatusIcon tone={on ? "good" : "none"} size={14} />
          {on ? `On · ${timeLeft(on.until)}` : "Off"}
        </span>
      </div>
      {on ? (
        <>
          {on.reason && <p className="cap ap-sup-why">“{on.reason}”</p>}
          <div className="ap-sup-acts">
            <Button size="sm" onClick={() => void end()} data-testid="support-end">End now</Button>
            <Button size="sm" variant="primary" onClick={open} data-testid="support-open">Open their screens</Button>
          </div>
          <p className="cap ap-sup-why">Everything you change is logged. {first} sees it in their Activity log.</p>
        </>
      ) : salon.owner_joined && salon.owner_phone ? (
        <>
          <p className="cap ap-sup-why">You see health only. {first} turns on 24h access in Settings → Support.</p>
          <a className="btn sm" data-testid="support-ask" href={`sms:${salon.owner_phone}?&body=${encodeURIComponent(ask)}`}>Ask {first} for 24h access</a>
        </>
      ) : <p className="cap ap-sup-why">The owner hasn’t joined yet, so support can’t be turned on.</p>}
    </section>
  );
}
