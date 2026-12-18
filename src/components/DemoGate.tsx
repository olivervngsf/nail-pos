"use client";
// Demo logins (555-010-xxxx, Lotus Demo Nails) only work on a device a platform admin unlocked (src/lib/demoLock.ts).
// Signed in with a demo number on a locked device (or the 12h unlock ran out) = signed out here + this note.
import { useEffect, useState } from "react";
import { signOut } from "@/lib/auth";
import { DEMO_LOCKED, isDemoPhone } from "@/lib/demoLock";
import { demoUnlocked } from "@/lib/demoGate";
import { getSupabase } from "@/lib/supabase/client";
import { useLang } from "@/components/AppProviders";

export default function DemoGate() {
  const { lang } = useLang();
  const vi = lang === "vi";
  const [shut, setShut] = useState(false);

  useEffect(() => {
    const c = getSupabase();
    if (!c || process.env.NEXT_PUBLIC_SMS_LOGIN !== "on") return;
    const look = async () => {
      const { data } = await c.auth.getSession();
      const phone = data.session?.user.phone;
      if (!isDemoPhone(phone) || (await demoUnlocked())) return;
      await signOut();
      setShut(true);
    };
    void look();
    const t = setInterval(() => void look(), 5 * 60_000); // the 12h unlock runs out while the screen is open
    const { data } = c.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN") setTimeout(() => void look(), 0); });
    return () => { clearInterval(t); data.subscription.unsubscribe(); };
  }, []);
  if (!shut) return null;

  return (
    <div className="tw-gate" role="alertdialog" aria-modal="true" aria-label={vi ? "Tài khoản demo" : "Demo login"} data-testid="demo-gate">
      <div className="card pad in" style={{ width: "100%", maxWidth: 380, padding: 28, gap: 14 }}>
        <div className="logo" style={{ margin: 0 }}>P</div>
        <b className="h2">{vi ? "Tài khoản demo đã khóa" : "Demo login is locked"}</b>
        <span className="cap">{vi ? DEMO_LOCKED.vi : DEMO_LOCKED.en}</span>
        <button type="button" className="btn primary block" onClick={() => { location.href = "/login"; }}>{vi ? "Đăng nhập bằng số của bạn" : "Sign in with your own number"}</button>
      </div>
    </div>
  );
}
