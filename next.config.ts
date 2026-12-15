import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The version this browser is running (Vercel's commit), compared with /api/version by AppUpdate.
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
};

export default nextConfig;
