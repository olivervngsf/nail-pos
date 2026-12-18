"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SMS_ON, amPlatformAdmin, homeFor, isSignedIn, myMemberships } from "@/lib/auth";
import { useTranslations } from "next-intl";
import { afterSecondStep } from "@/lib/mfa";
import { useLang } from "@/components/AppProviders";
import { Segmented } from "@/components/kit";

export default function Home() {
  const t = useTranslations("home");
  const tl = useTranslations("lang");
  const { lang, setLang } = useLang();
  const router = useRouter();
  // Real site: show nothing until we know who this is (no flash of the start card).
  const [ready, setReady] = useState(!SMS_ON);
  // Already signed in on this device → skip the start screen, go to your home (Today, tech phone or setup).
  // Real site, not signed in → the public waitlist page (Oliver, Dec 16: no official page yet; it has a Sign in link).
  useEffect(() => {
    void isSignedIn().then(async (yes) => {
      if (!yes) { if (SMS_ON) router.replace("/waitlist" + window.location.search); return; }
      await afterSecondStep(); // 2-step on: salons only show after the code
      const ms = await myMemberships();
      router.replace(homeFor(ms, !ms.length && (await amPlatformAdmin()))); // admin with no salon → /admin
    }).catch(() => setReady(true) /* offline: show the start card */);
  }, [router]);
  if (!ready) return <main aria-busy="true" style={{ minHeight: "100dvh" }} />;
  return (
    <main style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div className="card pad in" style={{ width: "100%", maxWidth: 440, padding: 28, gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="logo" style={{ margin: 0 }}>P</div>
          <Segmented label={tl("label")} value={lang} onChange={setLang} options={[{ value: "en", label: "EN" }, { value: "vi", label: "VI" }]} />
        </div>
        <h1 className="h1">PolishOS</h1>
        <p className="cap lead">{t("tagline")}</p>
        {SMS_ON ? <>
          {/* Real version: salons are made by PolishOS; owners and staff get an invite link + code. */}
          <Link className="btn primary block" href="/login" data-testid="sign-in">{t("signInMain")}</Link>
          <Link className="btn block" href="/invite" data-testid="have-code">{t("haveCode")}</Link>
          <p className="cap" style={{ margin: 0 }}>{t("askInvite")}</p>
        </> : <>
          <Link className="btn primary block" href="/setup">{t("setup")}</Link>
          <Link className="btn block" href="/join/DEMO">{t("join")}</Link>
          <Link className="btn ghost block" href="/login" data-testid="sign-in">{t("signIn")}</Link>
          <div className="demo">{t("test")}</div>
        </>}
      </div>
    </main>
  );
}
