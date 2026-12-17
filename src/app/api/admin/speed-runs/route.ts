// Load test → Founder Admin → Speed → Load tests. The GitHub workflow "Load test (test database)" POSTs its summary here
// with Authorization: Bearer CRON_SECRET; saved with the server key into speed_runs (migration 20270308000001).
// Only the GitHub secret is accepted (not the database's own cron token): runs come from the workflow only.
import { asServer, fail } from "@/lib/server/pay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const n = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : undefined);

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return fail(401, "Not allowed.");
  const db = asServer();
  if (!db) return fail(503, "Server key missing.");
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b.name !== "string" || !b.name.trim()) return fail(400, "name is required.");
  const s = (b.summary ?? {}) as Record<string, unknown>;
  const summary = {
    p50: n(s.p50, 600_000), p95: n(s.p95, 600_000), errors: n(s.errors, 10_000_000), screens: n(s.screens, 100_000),
    screensWanted: n(s.screensWanted, 100_000), salons: n(s.salons, 100_000), minutes: n(s.minutes, 10_000),
    note: typeof s.note === "string" ? s.note.slice(0, 300) : undefined,
    url: typeof s.url === "string" && /^https:\/\/github\.com\//.test(s.url) ? s.url.slice(0, 300) : undefined,
  };
  const { data, error } = await db.from("speed_runs").insert({ name: b.name.trim().slice(0, 80), capacity: n(b.capacity, 100_000) ?? null, summary }).select("id").single();
  if (error) return fail(500, error.message);
  return Response.json({ ok: true, id: data.id });
}
