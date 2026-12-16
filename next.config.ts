import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The version this browser is running (Vercel's commit), compared with /api/version by AppUpdate.
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
  // Menu reader opens pages in a real browser (src/lib/server/renderPage.ts): keep these out of the bundle and ship
  // Chromium's packed files with that one route.
  serverExternalPackages: ["@sparticuz/chromium", "playwright-core"],
  outputFileTracingIncludes: { "/api/menu-import": ["./node_modules/@sparticuz/chromium/bin/**"] },
};

export default nextConfig;
