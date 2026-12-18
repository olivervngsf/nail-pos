// Founder Admin → System → Sentry alerts → "Send a test error": proves server errors reach Sentry.
// Platform admins only. Says plainly when Sentry is off on this site (no DSN in Vercel).
import * as Sentry from "@sentry/nextjs";
import { asUser, fail } from "@/lib/server/pay";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const sb = await asUser(req);
  if (!sb) return fail(401, "Sign in first.");
  const { data: admin } = await sb.rpc("is_platform_admin");
  if (!admin) return fail(403, "Platform admins only.");
  if (!Sentry.getClient()) return Response.json({ on: false });
  const id = Sentry.captureException(new Error("PolishOS test error (server) · sent from Admin → System"));
  const sent = await Sentry.flush(3000);
  return Response.json({ on: true, sent, id });
}
