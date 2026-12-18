// Demo logins lock (src/lib/demoLock.ts). action "unlock" = platform admin gets a 12h pass for this device;
// action "check" = anyone asks "is this pass real?" (the pass is useless without the fixed demo code anyway).
import { asUser, fail } from "@/lib/server/pay";
import { makePass, passOk } from "@/lib/server/demoPass";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { action?: string; pass?: { exp?: number; sig?: string } };
  if (body.action === "unlock") {
    const sb = await asUser(req);
    if (!sb) return fail(401, "Sign in first.");
    const { data: admin } = await sb.rpc("is_platform_admin");
    if (!admin) return fail(403, "Platform admins only.");
    const pass = makePass();
    if (!pass) return fail(503, "The server key isn't set in Vercel.");
    return Response.json({ pass });
  }
  return Response.json({ ok: passOk(body.pass) });
}
