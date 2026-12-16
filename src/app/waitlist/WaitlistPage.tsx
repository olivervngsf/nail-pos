"use client";
// Waitlist page = look 1+ "Clean · pain solved": headline, email + "I'm the" box, 4 things salons say → what changes
// (each with a small DRAWN card, never a real screen), 3 facts, the email box again. ?src=instagram is kept with the
// signup; ?confirm=<token> is the link in the confirm email. Saves through /api/waitlist only.
import { useEffect, useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ROLES, TECHS, cleanEmail, type Role, type Techs } from "@/lib/waitlist";

type Sent = { id?: string; already?: boolean };
const post = async (body: Record<string, unknown>) => {
  const r = await fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; id?: string; already?: boolean };
  if (!r.ok || !j.ok) throw new Error(j.error || "Couldn't save right now. Try again.");
  return j;
};

/** One signup box. The page shows it twice (top + bottom); both share the result so the bottom one says "on the list" too. */
function JoinForm({ where, sent, onSent, src }: { where: "top" | "end"; sent: Sent | null; onSent: (s: Sent) => void; src: string | null }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("owner");
  const [hp, setHp] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [techs, setTechs] = useState<Techs | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!cleanEmail(email)) { setErr("Add a full email, like you@salon.com."); return; }
    setBusy(true); setErr("");
    try { onSent(await post({ action: "join", email, role, src, hp })); }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  const pick = (t: Techs) => { setTechs(t); if (sent?.id) void post({ action: "techs", id: sent.id, techs: t }).catch(() => {}); };

  if (sent) return (
    <div className="wl-ok" role="status" data-testid={`wl-ok-${where}`}>
      <b>{sent.already ? "You're already on the list." : "You're on the list."}</b>
      <span>{sent.already ? "We'll write when we open near you." : "Check your email and tap Confirm. We'll write when we open near you."}</span>
      {where === "top" && !sent.already && <>
        <span className="wl-q">How many techs work at your salon? <small>Optional</small></span>
        <div className="wl-chips" role="group" aria-label="How many techs">
          {TECHS.map((t) => <button key={t} type="button" className={`chip${techs === t ? " on" : ""}`} aria-pressed={techs === t} onClick={() => pick(t)}>{t.replace("-", "–")}</button>)}
        </div>
        {techs && <span className="wl-thanks">Thanks, saved.</span>}
      </>}
    </div>
  );
  return (
    <form className="wl-form" onSubmit={submit} noValidate data-testid={`wl-form-${where}`}>
      <div className="wl-f">
        <label className="lbl" htmlFor={`${id}-e`}>Your email</label>
        <input id={`${id}-e`} className={`inp${err ? " err" : ""}`} type="email" autoComplete="email" inputMode="email" value={email}
          onChange={(e) => { setEmail(e.target.value); setErr(""); }} aria-invalid={!!err} aria-describedby={err ? `${id}-h` : undefined} data-testid="wl-email" />
      </div>
      <div className="wl-f wl-role">
        <label className="lbl" htmlFor={`${id}-r`}>I&apos;m the</label>
        <select id={`${id}-r`} className="inp" value={role} onChange={(e) => setRole(e.target.value as Role)} data-testid="wl-role">
          {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>
      <input className="wl-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} name="company_site" />
      <button className="btn primary wl-go" type="submit" disabled={busy} data-testid="wl-join">{busy ? "Saving…" : "Join the waitlist"}</button>
      {err && <p id={`${id}-h`} className="hint err wl-err" role="alert">{err}</p>}
    </form>
  );
}

const PAINS = [
  { say: "“Who’s next? She skipped me.”", fix: "Turns everyone can see", why: "The whole team sees who’s next and why. You still decide.", card: "turns" },
  { say: "“Where did my tip go?”", fix: "Every tip, by tech", why: "Card and cash, the same numbers for the owner and the tech.", card: "tips" },
  { say: "“Are you done yet?”", fix: "Tech taps Finish", why: "The desk sees Ready to pay. No walking over to ask.", card: "ready" },
  { say: "“Counting cash at 9 PM again.”", fix: "The day adds up as you go", why: "Card, cash and tips match before you lock the door.", card: "close" },
] as const;

/** Drawn cards: simple shapes with sample numbers, techs A–D. Not the app's real screens (public-safe). */
function Drawn({ kind }: { kind: (typeof PAINS)[number]["card"] }) {
  const Row = ({ a, n, v, tone }: { a: string; n: string; v: string; tone?: "ok" | "wait" }) => (
    <div className="wd-ln"><span><i className="wd-av">{a}</i>{n}</span><span className={`wd-pill${tone ? ` ${tone}` : ""}`}>{v}</span></div>
  );
  return (
    <div className="wd" aria-hidden="true">
      {kind === "turns" && <><div className="wd-hd"><span>Turns today</span><span className="wd-pill">You decide</span></div>
        <Row a="B" n="Tech B" v="2 turns · Next" tone="ok" /><Row a="A" n="Tech A" v="3 turns" /><Row a="D" n="Tech D" v="3 turns" /></>}
      {kind === "tips" && <><div className="wd-hd"><span>Tips today</span><span className="wd-pill">Every dollar</span></div>
        <Row a="A" n="Tech A" v="$86" /><div className="wd-bar"><i style={{ width: "80%" }} /></div>
        <Row a="B" n="Tech B" v="$64" /><div className="wd-bar"><i style={{ width: "60%" }} /></div></>}
      {kind === "ready" && <><div className="wd-hd"><span><i className="wd-dot" />Ready to pay</span><span className="wd-pill wait">Now</span></div>
        <Row a="A" n="Tech A finished" v="$55" /><Row a="C" n="Tech C in chair" v="24 min" /></>}
      {kind === "close" && <><div className="wd-hd"><span>Close day</span><span className="wd-pill ok">✓ Matches</span></div>
        <div className="wd-big">$2,480</div><Row a="$" n="Card" v="$1,910" /><Row a="$" n="Cash" v="$570" /><Row a="$" n="Tips to techs" v="$412" /></>}
    </div>
  );
}

function Confirm({ token }: { token: string }) {
  const [state, setState] = useState<"busy" | "ok" | "bad">("busy");
  const [err, setErr] = useState("");
  useEffect(() => { post({ action: "confirm", token }).then(() => setState("ok"), (e) => { setErr((e as Error).message); setState("bad"); }); }, [token]);
  return (
    <div className={`wl-confirm ${state}`} role="status" data-testid="wl-confirm">
      {state === "busy" ? "Confirming your email…" : state === "ok" ? <><b>Email confirmed.</b> You&apos;re on the PolishOS waitlist. We&apos;ll write when we open near you.</> : err}
    </div>
  );
}

export default function WaitlistPage() {
  const q = useSearchParams();
  const src = q.get("src");
  const token = q.get("confirm");
  const [sent, setSent] = useState<Sent | null>(null);

  return (
    <div className="wl-page">
      <div className="wl-in">
        <header className="wl-bar">
          <span className="wl-logo"><i aria-hidden="true" />PolishOS</span>
          <Link className="wl-signin" href="/login" data-testid="wl-signin">Sign in</Link>
        </header>

        {token && <Confirm token={token} />}

        <section className="wl-hero">
          <h1>The nail salon app,<br />made by salon people.</h1>
          <p className="wl-sub">Fair turns, clear tips and a day that adds up. One app for the owner, the front desk and every tech.</p>
          <JoinForm where="top" sent={sent} onSent={setSent} src={src} />
          {!sent && <p className="wl-fine">We open salon by salon and set each one up in person. Launch news only.</p>}
        </section>

        <section aria-labelledby="wl-heard">
          <h2 id="wl-heard" className="wl-kick">What we heard in salons</h2>
          <div className="wl-pains">
            {PAINS.map((p) => (
              <div className="wl-pr" key={p.card}>
                <q>{p.say}</q>
                <span className="wl-arw" aria-hidden="true">→</span>
                <div><b>{p.fix}</b><span>{p.why}</span></div>
                <Drawn kind={p.card} />
              </div>
            ))}
          </div>
        </section>

        <section className="wl-also" aria-label="Also">
          <div><b>Staff use a PIN, not a password</b><span>Their phone number and a PIN. Vietnamese or English on each screen.</span></div>
          <div><b>Keeps working when Wi-Fi drops</b><span>Tickets save on the device and catch up later.</span></div>
          <div><b>One price for the whole salon</b><span>No fee per tech. Card fees shown on every ticket.</span></div>
        </section>

        <section className="wl-last">
          <h2>Be first when we open near you.</h2>
          <JoinForm where="end" sent={sent} onSent={setSent} src={src} />
        </section>

        <footer className="wl-foot">
          <span>© EO Collective · PolishOS</span>
          <span><Link href="/legal/privacy">Privacy</Link> · support@polishosapp.com</span>
        </footer>
      </div>
    </div>
  );
}
