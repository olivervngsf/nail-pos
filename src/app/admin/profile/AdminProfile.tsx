"use client";
// Founder Admin → Profile (Dec 17, Oliver: "admin → Profile opened Lan's account"). An admin with no salon has no
// salon profile, so /me (a salon page) showed whoever this browser remembered. This page is the admin's OWN login only:
// who (admin name + sign-in phone), and how they sign in (email, password, 2-step). Never reads salon data.
import { useEffect, useState } from "react";
import SignInEmail from "@/components/SignInEmail";
import SignInPassword from "@/components/SignInPassword";
import TwoStep from "@/components/TwoStep";
import { SMS_ON } from "@/lib/auth";
import { fmtPhone } from "@/lib/onboarding/data";
import { getSupabase } from "@/lib/supabase/client";
import { AdminShell, useAdmin } from "../shell";

export default function AdminProfile() {
  const admin = useAdmin();
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  useEffect(() => {
    if (!SMS_ON) return;
    void getSupabase()?.auth.getUser().then(({ data }) => {
      setPhone(data.user?.phone ? fmtPhone(data.user.phone.replace(/^1/, "")) : "");
      setEmail(data.user?.email ?? "");
    }).catch(() => {});
  }, []);
  const name = admin.data?.me || "Admin";
  return (
    <AdminShell tab="profile" admin={admin} title="Profile">
      <section className="card pad" data-testid="admin-profile" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: "space-between" }}><span className="cap">Name</span><b data-testid="admin-profile-name">{name}</b></div>
        <div className="row" style={{ justifyContent: "space-between" }}><span className="cap">Cell phone · sign-in</span><span className="num">{phone || (SMS_ON ? "—" : "(408) 555-0109")}</span></div>
        {email && <div className="row" style={{ justifyContent: "space-between" }}><span className="cap">Email</span><span>{email}</span></div>}
        <div className="row" style={{ justifyContent: "space-between" }}><span className="cap">Role</span><span>PolishOS admin</span></div>
      </section>
      <h2 className="h2" style={{ marginTop: 24 }}>Sign in + security</h2>
      <section className="card pad" style={{ gap: 12 }}>
        <SignInEmail vi={false} />
        <div className="sep" />
        <SignInPassword vi={false} />
        <div className="sep" />
        <TwoStep vi={false} />
      </section>
    </AdminShell>
  );
}
