import * as Sentry from "@sentry/nextjs";
import { buildSentryOptions } from "@/lib/observability/sentry";

// Browser. The NEXT_PUBLIC_* values are inlined by `next build` (they must be written out like this, not read dynamically).
// No session replay, no tracing (the browser sends no performance data) and no DSN: nothing is initialised.
const options = buildSentryOptions(
  {
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
  },
  process.env.NODE_ENV,
);

if (options) Sentry.init(options);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
