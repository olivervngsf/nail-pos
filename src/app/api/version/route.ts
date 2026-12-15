// The version now live (Vercel commit). Screens compare it with the one they run (AppUpdate). No data, no auth.
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ v: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" }, { headers: { "Cache-Control": "no-store" } });
}
