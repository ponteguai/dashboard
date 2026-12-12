import * as Sentry from "@sentry/nextjs";
import { buildSentryOptions } from "@/lib/observability/sentry";

// Node.js runtime (route handlers, Server Components, Server Actions). Read at run time; no SENTRY_DSN: nothing is initialised.
const options = buildSentryOptions(
  {
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    tracesSampleRate: process.env.SENTRY_TRACES_SAMPLE_RATE,
  },
  process.env.NODE_ENV,
);

if (options) Sentry.init(options);
