"use client";
// Who am I, for the bottom-left profile pop-up on every desk screen. Opens instantly from the device cache (works offline),
// then checks the server once per tab. Salon device: the person who unlocked with their PIN is shown ("acting").
import { useEffect, useState } from "react";
import { SMS_ON, getDevice, isSignedIn, myMemberships, type Device, type Role } from "@/lib/auth";
import { getActing } from "@/lib/desk";
import { getSupabase } from "@/lib/supabase/client";

export type Me = { name: string; role: Role; salonId: string; salonName: string; salons: { id: string; name: string }[] };
export const DEMO_ME: Me = { name: "Mai Nguyen", role: "owner", salonId: "demo", salonName: "Test Nails", salons: [{ id: "demo", name: "Test Nails" }] };

const KEY = "nailpos.me";
// The device copy carries the login it belongs to (uid): another login on this browser never sees it (Dec 17: an admin
// with no salon opened Profile and saw "Lan Nguyen", the last person signed in here).
type Saved = Me & { uid?: string };
const read = (uid: string | null): Me | null => {
  try { const r = localStorage.getItem(KEY); const v = r ? (JSON.parse(r) as Saved) : null; return v && uid && v.uid === uid ? v : null; } catch { return null; }
};
const drop = () => { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } };
export const isAdminRole = (r: Role) => r === "owner" || r === "manager";

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const [device, setDevice] = useState<Device | null>(null);
  const [acting, setActing] = useState<ReturnType<typeof getActing>>(null);
  // ready = the sign-in check finished (so screens can tell "still loading" from "not signed in").
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setDevice(getDevice());
    setActing(getActing());
    if (!SMS_ON) { setMe(DEMO_ME); setReady(true); return; }
    void (async () => {
      try {
        // Local only (no network): who is signed in on this browser, so the device copy shows at once offline.
        const uid = (await getSupabase()?.auth.getSession())?.data.session?.user.id ?? null;
        setMe(read(uid));
        if (!uid) { drop(); return; }
        if (!(await isSignedIn())) return;
        const ms = await myMemberships();
        // No salon of my own (e.g. a PolishOS admin): no salon profile, never someone else's copy.
        if (!ms.length) { drop(); setMe(null); return; }
        const d = getDevice();
        const saved = (() => { try { return localStorage.getItem("nailpos.salon"); } catch { return null; } })();
        const m = ms.find((x) => x.salon_id === (d?.salonId ?? saved)) ?? ms[0];
        const v: Me = { name: m.display_name, role: m.role, salonId: m.salon_id, salonName: m.salon_name, salons: ms.map((x) => ({ id: x.salon_id, name: x.salon_name })) };
        setMe(v);
        try { localStorage.setItem(KEY, JSON.stringify({ ...v, uid })); } catch { /* storage blocked */ }
      } catch { /* offline: keep the cached copy */ }
      finally { setReady(true); }
    })();
  }, []);
  const isDevice = !!device && !!me && (device.salonId === me.salonId || !SMS_ON);
  return { me, device, acting: isDevice ? acting : null, isDevice, ready };
}
