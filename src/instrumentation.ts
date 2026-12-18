// Error alerts (Sentry). Off until SENTRY_DSN / NEXT_PUBLIC_SENTRY_DSN is set in Vercel.
// Never sends client or staff details: see src/lib/sentryScrub.ts.
import * as Sentry from "@sentry/nextjs";
import { sentryBase } from "@/lib/sentryScrub";

export async function register() {
  const dsn = process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({ ...sentryBase, dsn, environment: process.env.VERCEL_ENV ?? "development", release: process.env.VERCEL_GIT_COMMIT_SHA });
}

export const onRequestError = Sentry.captureRequestError;
