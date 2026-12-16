// Waitlist signups (polishosapp.com/waitlist). No sign-in. Only this route writes public.waitlist (secret key).
//   { action: "join", email, role, src, hp }  → saves once per email, sends one "tap to confirm" email (Resend).
//   { action: "confirm", token }              → the link in that email; marks the email confirmed.
//   { action: "techs", id, techs }            → the optional "how many techs?" answer after joining.
// Spam guard: hp = a hidden field people never fill; at most 5 new emails an hour from one network (hashed, never the IP).
// No database (test copy) → says ok with demo:true and saves nothing.
import { createHash } from "node:crypto";
import { asServer, originOf } from "@/lib/server/pay";
import { sendEmail } from "@/lib/server/email";
import { cleanEmail, cleanRole, cleanSrc, cleanTechs, confirmEmail, newSignupEmail, notifyTo } from "@/lib/waitlist";

export const runtime = "nodejs";

const ok = (b: Record<string, unknown> = {}) => Response.json({ ok: true, ...b });
const no = (error: string, status = 400) => Response.json({ ok: false, error }, { status });
const netOf = (req: Request) => {
  const ip = (req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip") ?? "").split(",")[0].trim();
  return ip ? createHash("sha256").update(`waitlist:${ip}`).digest("hex").slice(0, 32) : null;
};

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = asServer();

  if (b.action === "confirm") {
    const token = typeof b.token === "string" && /^[0-9a-f]{32}$/.test(b.token) ? b.token : null;
    if (!token) return no("This link doesn't work. Join again below.", 404);
    if (!db) return ok({ demo: true });
    const { data } = await db.from("waitlist").update({ confirmed_at: new Date().toISOString() }).eq("token", token).is("confirmed_at", null).select("id");
    if (data?.length) return ok();
    const { data: had } = await db.from("waitlist").select("id").eq("token", token).maybeSingle();
    return had ? ok({ already: true }) : no("This link doesn't work. Join again below.", 404);
  }

  if (b.action === "techs") {
    const techs = cleanTechs(b.techs), id = typeof b.id === "string" && /^[0-9a-f-]{36}$/.test(b.id) ? b.id : null;
    if (!techs || !id) return no("Pick one.");
    if (!db) return ok({ demo: true });
    await db.from("waitlist").update({ techs }).eq("id", id);
    return ok();
  }

  if (b.action !== "join") return no("Unknown action.");
  if (typeof b.hp === "string" && b.hp.trim()) return ok();   // a bot filled the hidden field: look fine, save nothing
  const email = cleanEmail(b.email);
  if (!email) return no("Add a full email, like you@salon.com.");
  if (!db) return ok({ demo: true });

  const { data: had } = await db.from("waitlist").select("id, token, confirmed_at, confirm_sent_at").eq("email", email).maybeSingle();
  let row = had as { id: string; token: string; confirmed_at: string | null; confirm_sent_at: string | null } | null;
  if (!row) {
    const net = netOf(req);
    if (net) {
      const { count } = await db.from("waitlist").select("id", { count: "exact", head: true }).eq("net", net).gte("created_at", new Date(Date.now() - 36e5).toISOString());
      if ((count ?? 0) >= 5) return no("Too many signups from this network. Try again in an hour.", 429);
    }
    const ins = await db.from("waitlist").insert({ email, role: cleanRole(b.role), src: cleanSrc(b.src), net }).select("id, token, confirmed_at, confirm_sent_at").single();
    if (ins.error) return no("Couldn't save right now. Try again.", 500);
    row = ins.data;
    // New email on the list → a short note to us (Oliver, Dec 16). Never blocks the signup.
    const to = notifyTo(process.env.WAITLIST_NOTIFY_TO);
    if (to) await sendEmail(to, newSignupEmail({ email, role: cleanRole(b.role), src: cleanSrc(b.src), adminLink: `${originOf(req)}/admin/waitlist` }), "").catch(() => null);
  }
  if (row.confirmed_at) return ok({ id: row.id, already: true });
  // One confirm email, again only after 10 minutes (someone tapping Join twice gets one email).
  const recent = row.confirm_sent_at && Date.now() - new Date(row.confirm_sent_at).getTime() < 10 * 60e3;
  if (!recent) {
    const [sent] = await sendEmail(email, confirmEmail(`${originOf(req)}/waitlist?confirm=${row.token}`), "").catch(() => ["failed"] as const);
    if (sent === "sent") await db.from("waitlist").update({ confirm_sent_at: new Date().toISOString() }).eq("id", row.id);
  }
  return ok({ id: row.id });
}
