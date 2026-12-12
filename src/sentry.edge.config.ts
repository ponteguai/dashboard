import * as Sentry from "@sentry/nextjs";
import { buildSentryOptions } from "@/lib/observability/sentry";

// Edge runtime (only code that opts into `runtime = "edge"`). Same variables as the Node.js runtime.
const options = buildSentryOptions(
  {
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    tracesSampleRate: process.env.SENTRY_TRACES_SAMPLE_RATE,
  },
  process.env.NODE_ENV,
);

if (options) Sentry.init(options);
