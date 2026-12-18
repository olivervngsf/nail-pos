// Browser error alerts (Sentry). Off until NEXT_PUBLIC_SENTRY_DSN is set. Never sends client phone numbers,
// emails, codes or names (src/lib/sentryScrub.ts); no session replay.
import * as Sentry from "@sentry/nextjs";
import { sentryBase } from "@/lib/sentryScrub";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({ ...sentryBase, dsn, environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? "development", release: process.env.NEXT_PUBLIC_BUILD_ID });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
