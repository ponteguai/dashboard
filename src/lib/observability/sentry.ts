import type { ErrorEvent, EventHint } from "@sentry/nextjs";
import { REDACTED, isSensitiveKey, redactDeep, redactHeaders, scrubString } from "./redaction";

// Pure helpers behind `sentry.server.config.ts`, `sentry.edge.config.ts` and `instrumentation-client.ts`: which errors are
// worth reporting and what may leave the process. Nothing here imports the SDK at runtime, so it is safe in every runtime.

export interface SentryEnv {
  /** `NEXT_PUBLIC_SENTRY_DSN`, shared by the server, the edge and the browser. Empty: Sentry is off. */
  dsn?: string | undefined;
  environment?: string | undefined;
  /** `package.json` version, inlined at build time (`NEXT_PUBLIC_SENTRY_RELEASE`). */
  release?: string | undefined;
  /** Raw `SENTRY_TRACES_SAMPLE_RATE`. */
  tracesSampleRate?: string | undefined;
}

/** A share between 0 and 1; anything else (empty, text, out of range) is 0, so traces are opt-in. */
export function parseSampleRate(value: string | undefined): number {
  const text = value?.trim();
  if (!text) return 0;
  const rate = Number(text);
  return Number.isFinite(rate) && rate >= 0 && rate <= 1 ? rate : 0;
}

// Next.js uses errors as control flow: they carry a `digest` that starts with one of these (and, in some versions, the same text as the message)
const NEXT_CONTROL_FLOW = /^(NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR_FALLBACK|DYNAMIC_SERVER_USAGE|BAILOUT_TO_CLIENT_SIDE_RENDERING|NEXT_PRERENDER_INTERRUPTED)\b/;
const ABORTED_MESSAGE = /^(aborted|request aborted|the operation was aborted\.?|the user aborted a request\.?|this operation was aborted)$/i;
const ABORTED_NAMES = new Set(["AbortError", "ResponseAborted"]);
const ABORTED_CODES = new Set(["ECONNRESET", "ERR_STREAM_PREMATURE_CLOSE", "ERR_HTTP_REQUEST_TIMEOUT"]);

const field = (error: object, key: string): unknown => (error as Record<string, unknown>)[key];

/**
 * Whether an error is worth an alert: Next.js control flow (redirect, notFound), aborted requests and `ApiError`s of
 * 4xx statuses (validation, permission, not found, rate limits: the person's problem, already shown to them) are not.
 * Network failures (status 0) and 5xx answers are. Duck-typed because errors cross the Server Action boundary.
 */
export function shouldReportError(error: unknown): boolean {
  if (error === null || typeof error !== "object") return true;

  const digest = field(error, "digest");
  const message = field(error, "message");
  if (typeof digest === "string" && NEXT_CONTROL_FLOW.test(digest)) return false;
  if (typeof message === "string" && NEXT_CONTROL_FLOW.test(message)) return false;

  const name = field(error, "name");
  const code = field(error, "code");
  if (typeof name === "string" && ABORTED_NAMES.has(name)) return false;
  if (typeof code === "string" && ABORTED_CODES.has(code)) return false;
  if (typeof message === "string" && ABORTED_MESSAGE.test(message.trim())) return false;

  const status = field(error, "status");
  if (name === "ApiError" && typeof status === "number" && status >= 400 && status < 500) return false;
  return true;
}

type Loose = Record<string, unknown>;
const record = (value: unknown): Loose => (value !== null && typeof value === "object" ? (value as Loose) : {});
const list = (value: unknown): Loose[] => (Array.isArray(value) ? value.map(record) : []);

/** The path of a URL (no origin, query or fragment; those can carry order and preview tokens), scrubbed like any text. */
function pathOnly(url: string): string {
  try {
    return scrubString(new URL(url, "http://localhost").pathname);
  } catch {
    return "(unparseable)";
  }
}

const KEPT_HEADERS = /^(x-request-id|user-agent|content-type)$/i;
const DROPPED_DATA_KEYS = /query|fragment|body|cookie|header/i;
const URL_DATA_KEYS = /(^|[._])(url|target|from|to)(\.full)?$/i;
const CLICK_BREADCRUMBS = /^(console|ui\.click|ui\.input)$/;

function scrubData(data: unknown): Loose | undefined {
  if (data === null || typeof data !== "object") return undefined;
  const clean: Loose = {};
  for (const [key, value] of Object.entries(data as Loose)) {
    if (DROPPED_DATA_KEYS.test(key)) continue;
    clean[key] = typeof value === "string" && URL_DATA_KEYS.test(key) ? pathOnly(value) : isSensitiveKey(key) ? REDACTED : redactDeep(value);
  }
  return clean;
}

const scrubTags = (tags: unknown): Loose => {
  const clean: Loose = {};
  for (const [key, value] of Object.entries(record(tags))) clean[key] = isSensitiveKey(key) ? REDACTED : typeof value === "string" ? scrubString(value, { opaque: false }) : value;
  return clean;
};

/**
 * Last line of defence before anything leaves the process (LGPD: the dashboard shows customer and order data): drops
 * cookies, request bodies, query strings and every header but a few harmless ones, keeps only the user id (no e-mail,
 * name or IP), removes console and click breadcrumbs, and scrubs every string that remains.
 */
export function scrubSentryEvent<T extends object>(event: T): T {
  const source = event as Loose;
  const clean: Loose = { ...source };

  if (source.request) {
    const request = record(source.request);
    clean.request = {
      method: request.method,
      url: typeof request.url === "string" ? pathOnly(request.url) : undefined,
      headers: request.headers ? Object.fromEntries(Object.entries(redactHeaders(record(request.headers))).filter(([name]) => KEPT_HEADERS.test(name))) : undefined,
    };
  }
  if (source.user) clean.user = { id: record(source.user).id };
  if (typeof source.message === "string") clean.message = scrubString(source.message);
  if (typeof source.transaction === "string") clean.transaction = scrubString(source.transaction);
  if (source.logentry) {
    const logentry = record(source.logentry);
    clean.logentry = { ...logentry, message: typeof logentry.message === "string" ? scrubString(logentry.message) : logentry.message, params: undefined };
  }

  const exception = record(source.exception);
  if (exception.values) {
    clean.exception = {
      ...exception,
      values: list(exception.values).map((value) => {
        const stacktrace = record(value.stacktrace);
        return {
          ...value,
          value: typeof value.value === "string" ? scrubString(value.value) : value.value,
          // Local variables of a frame can hold anything
          stacktrace: value.stacktrace ? { ...stacktrace, frames: list(stacktrace.frames).map(({ vars: _vars, ...frame }) => frame) } : undefined,
        };
      }),
    };
  }

  if (source.extra) clean.extra = redactDeep(source.extra);
  if (source.tags) clean.tags = scrubTags(source.tags);
  if (source.contexts) {
    // The trace ids are long hex strings that must survive: they are not secrets
    const { trace, nextjs, ...others } = record(source.contexts);
    clean.contexts = {
      ...(redactDeep(others) as Loose),
      ...(trace ? { trace: { ...record(trace), data: scrubData(record(trace).data) } } : {}),
      // `request_path` of `onRequestError` still has the query string
      ...(nextjs ? { nextjs: { ...(redactDeep(nextjs) as Loose), ...(typeof record(nextjs).request_path === "string" ? { request_path: pathOnly(record(nextjs).request_path as string) } : {}) } } : {}),
    };
  }

  if (Array.isArray(source.breadcrumbs)) {
    clean.breadcrumbs = list(source.breadcrumbs)
      .filter((crumb) => !CLICK_BREADCRUMBS.test(String(crumb.category)))
      .map((crumb) => ({
        ...crumb,
        message: typeof crumb.message === "string" ? scrubString(crumb.message) : crumb.message,
        data: scrubData(crumb.data),
      }));
  }
  if (Array.isArray(source.spans)) {
    clean.spans = list(source.spans).map((span) => ({
      ...span,
      description: typeof span.description === "string" ? scrubString(span.description.replace(/\?\S*/g, "")) : span.description,
      data: scrubData(span.data),
    }));
  }
  return clean as T;
}

/** `beforeSend`: drops expected noise, then scrubs. If scrubbing itself fails the event is dropped rather than leaked. */
export function beforeSendError(event: ErrorEvent, hint?: EventHint): ErrorEvent | null {
  if (!shouldReportError(hint?.originalException)) return null;
  try {
    return scrubSentryEvent(event);
  } catch {
    return null;
  }
}

export function beforeSendTransaction<T extends object>(event: T): T | null {
  try {
    return scrubSentryEvent(event);
  } catch {
    return null;
  }
}

/** Browser noise that says nothing about the application. */
const IGNORED_ERRORS = ["ResizeObserver loop limit exceeded", "ResizeObserver loop completed with undelivered notifications."];

/**
 * The options shared by the server, edge and browser runtimes, or null when there is no DSN (local development, tests,
 * CI): the caller then does not initialise Sentry at all. No default PII, no session replay, no integration that records
 * user input.
 */
export function buildSentryOptions(env: SentryEnv, fallbackEnvironment: string) {
  const dsn = env.dsn?.trim();
  if (!dsn) return null;
  return {
    dsn,
    environment: env.environment?.trim() || fallbackEnvironment,
    release: env.release?.trim() || undefined,
    tracesSampleRate: parseSampleRate(env.tracesSampleRate),
    // SDK 11 streams spans by default and then ignores `beforeSendTransaction`, which would skip the scrubbing below
    traceLifecycle: "static" as const,
    sendDefaultPii: false,
    maxBreadcrumbs: 20,
    ignoreErrors: IGNORED_ERRORS,
    beforeSend: beforeSendError,
    beforeSendTransaction,
  };
}
