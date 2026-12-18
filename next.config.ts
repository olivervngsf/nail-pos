import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // The version this browser is running (Vercel's commit), compared with /api/version by AppUpdate.
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
  // Menu reader opens pages in a real browser (src/lib/server/renderPage.ts): keep these out of the bundle and ship
  // Chromium's packed files with that one route.
  serverExternalPackages: ["@sparticuz/chromium", "playwright-core"],
  outputFileTracingIncludes: { "/api/menu-import": ["./node_modules/@sparticuz/chromium/bin/**"] },
};

// Readable Sentry stack traces: only when SENTRY_AUTH_TOKEN (+ SENTRY_ORG, SENTRY_PROJECT) are set in Vercel, the build
// uploads its source maps to Sentry and keeps them off the public site. Without the token the build is unchanged.
export default process.env.SENTRY_AUTH_TOKEN
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT ?? "polishos",
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: true,
      sourcemaps: { deleteSourcemapsAfterUpload: true },
      telemetry: false,
    })
  : nextConfig;
