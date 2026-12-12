import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import { ApiError } from "@/lib/api/errors";
import { beforeSendError, beforeSendTransaction, buildSentryOptions, parseSampleRate, scrubSentryEvent, shouldReportError } from "./sentry";
import { REDACTED, scrubString } from "./redaction";

const nextError = (digest: string) => Object.assign(new Error("control flow"), { digest });

describe("shouldReportError", () => {
  it("ignores the Next.js control-flow errors (redirect, notFound, forbidden/unauthorized, dynamic bailouts)", () => {
    for (const digest of ["NEXT_REDIRECT;replace;/sign-in;307;", "NEXT_NOT_FOUND", "NEXT_HTTP_ERROR_FALLBACK;404", "NEXT_HTTP_ERROR_FALLBACK;403", "DYNAMIC_SERVER_USAGE", "BAILOUT_TO_CLIENT_SIDE_RENDERING"]) {
      expect(shouldReportError(nextError(digest))).toBe(false);
    }
    expect(shouldReportError(new Error("NEXT_REDIRECT"))).toBe(false);
    expect(shouldReportError(new Error("NEXT_NOT_FOUND"))).toBe(false);
  });

  it("ignores aborted requests", () => {
    expect(shouldReportError(new DOMException("The operation was aborted.", "AbortError"))).toBe(false);
    expect(shouldReportError(Object.assign(new Error("boom"), { name: "ResponseAborted" }))).toBe(false);
    expect(shouldReportError(Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" }))).toBe(false);
    expect(shouldReportError(new Error("aborted"))).toBe(false);
  });

  it("ignores ApiError 4xx (the person's problem) but reports 5xx and unreachable API", () => {
    for (const status of [400, 401, 403, 404, 409, 422, 429]) expect(shouldReportError(new ApiError(status, "x", "msg"))).toBe(false);
    for (const status of [500, 502, 503]) expect(shouldReportError(new ApiError(status, "x", "msg"))).toBe(true);
    expect(shouldReportError(new ApiError(0, "network_error", "Could not reach the API"))).toBe(true);
    // A Server Action error that crossed the boundary is a plain object with the same shape
    expect(shouldReportError({ name: "ApiError", status: 404, message: "x" })).toBe(false);
  });

  it("reports everything else, including non-Error throwables", () => {
    expect(shouldReportError(new TypeError("Cannot read properties of undefined"))).toBe(true);
    expect(shouldReportError(Object.assign(new Error("An error occurred in the Server Components render."), { digest: "1234567" }))).toBe(true);
    expect(shouldReportError("boom")).toBe(true);
    expect(shouldReportError(undefined)).toBe(true);
  });
});

describe("parseSampleRate", () => {
  it("defaults to 0 and accepts only values between 0 and 1", () => {
    expect(parseSampleRate(undefined)).toBe(0);
    expect(parseSampleRate("")).toBe(0);
    expect(parseSampleRate("0.25")).toBe(0.25);
    expect(parseSampleRate(" 1 ")).toBe(1);
    for (const bad of ["abc", "-1", "1.5", "NaN"]) expect(parseSampleRate(bad)).toBe(0);
  });
});

describe("buildSentryOptions", () => {
  it("is null (Sentry stays off) without a DSN", () => {
    expect(buildSentryOptions({}, "development")).toBeNull();
    expect(buildSentryOptions({ dsn: "  " }, "development")).toBeNull();
  });

  it("is private by default: no PII, no replay, traces off, release and environment from the env", () => {
    const options = buildSentryOptions({ dsn: "https://k@o1.ingest.sentry.io/2", environment: "staging", release: "0.3.0" }, "production")!;
    expect(options).toMatchObject({ dsn: "https://k@o1.ingest.sentry.io/2", environment: "staging", release: "0.3.0", tracesSampleRate: 0, sendDefaultPii: false });
    expect(options).not.toHaveProperty("replaysSessionSampleRate");
    expect(options).not.toHaveProperty("replaysOnErrorSampleRate");
    expect(buildSentryOptions({ dsn: "https://k@o1.ingest.sentry.io/2", tracesSampleRate: "0.1" }, "production")).toMatchObject({ environment: "production", tracesSampleRate: 0.1, release: undefined });
  });
});

describe("scrubString", () => {
  it("masks credentials and the personal data of customers", () => {
    const text = "Bearer abcdefghijkl.mnop; maria@exemplo.com CPF 123.456.789-09 CNPJ 12.345.678/0001-90 CEP 01310-100 tel (11) 91234-5678 https://x.com/a?token=abc123&b=1";
    const clean = scrubString(text);
    expect(clean).not.toMatch(/abcdefghijkl|maria|123\.456|12\.345|01310|91234|abc123/);
    expect(clean).toContain(REDACTED);
  });

  it("keeps UUIDs and, when asked, long identifiers", () => {
    const uuid = "3f2b8a1e-9c4d-4e6f-8a7b-1c2d3e4f5a6b";
    expect(scrubString(`order ${uuid}`)).toContain(uuid);
    expect(scrubString("user_2NNEqL2nrIRdJ194ndJqAnRNDrd")).toBe(REDACTED);
    expect(scrubString("user_2NNEqL2nrIRdJ194ndJqAnRNDrd", { opaque: false })).toBe("user_2NNEqL2nrIRdJ194ndJqAnRNDrd");
  });
});

describe("scrubSentryEvent", () => {
  const event = {
    event_id: "0123456789abcdef0123456789abcdef",
    message: "failed for maria@exemplo.com",
    transaction: "GET /orders/3f2b8a1e-9c4d-4e6f-8a7b-1c2d3e4f5a6b",
    user: { id: "user_abc", email: "maria@exemplo.com", username: "maria", ip_address: "200.1.2.3" },
    request: {
      method: "POST",
      url: "https://app.ponteguai.com.br/invite?token=SECRETSECRETSECRETSECRETSECRETSECRET#frag",
      query_string: "token=abc",
      cookies: { __session: "jwt" },
      data: { customerName: "Maria Silva", cpf: "123.456.789-09" },
      headers: { cookie: "__session=jwt", authorization: "Bearer abcdefghijklmnop", "user-agent": "Mozilla", "x-request-id": "req-1", referer: "https://x/?token=1", "content-type": "application/json" },
    },
    tags: { tenantId: "3f2b8a1e-9c4d-4e6f-8a7b-1c2d3e4f5a6b", clerkUserId: "user_2NNEqL2nrIRdJ194ndJqAnRNDrd", apiToken: "zzz" },
    extra: { password: "x", note: "contact maria@exemplo.com" },
    contexts: { trace: { trace_id: "0123456789abcdef0123456789abcdef", span_id: "0123456789abcdef", data: { "url.full": "https://a.b/c?x=1", "http.query": "x=1" } }, nextjs: { request_path: "/orders?email=a@b.co&token=t", route_type: "render" } },
    exception: { values: [{ type: "Error", value: "bad sk_live_abcdefgh12345678 for maria@exemplo.com", stacktrace: { frames: [{ filename: "a.js", vars: { secret: "s" } }] } }] },
    breadcrumbs: [
      { category: "console", message: "customer maria@exemplo.com" },
      { category: "ui.click", message: "body > button.Maria" },
      { category: "fetch", data: { url: "https://app.ponteguai.com.br/api/x?email=a@b.co", method: "POST" } },
      { category: "navigation", data: { from: "/a?b=1", to: "/c?d=2" } },
    ],
  } as unknown as ErrorEvent;

  const clean = scrubSentryEvent(event) as unknown as {
    event_id: string;
    request: Record<string, unknown>;
    user: unknown;
    extra: Record<string, string>;
    tags: Record<string, unknown>;
    contexts: { nextjs: Record<string, string>; trace: Record<string, unknown> };
    breadcrumbs: unknown[];
  };

  it("drops cookies, bodies, query strings and every header but harmless ones", () => {
    expect(clean.request).toEqual({ method: "POST", url: "/invite", headers: { "user-agent": "Mozilla", "x-request-id": "req-1", "content-type": "application/json" } });
    expect(JSON.stringify(clean)).not.toMatch(/__session|Maria Silva|123\.456|SECRETSECRET|authorization/i);
  });

  it("keeps only the user id (no e-mail, username or IP)", () => {
    expect(clean.user).toEqual({ id: "user_abc" });
  });

  it("scrubs messages, exception text, extra and contexts, and drops frame variables", () => {
    expect(JSON.stringify(clean)).not.toMatch(/maria@|sk_live|abcdefgh12345678|"vars"|a@b\.co/);
    expect(clean.extra.password).toBe(REDACTED);
    expect(clean.contexts.nextjs.request_path).toBe("/orders");
  });

  it("keeps the tenant and user id tags and the trace ids (they are identifiers, not secrets)", () => {
    expect(clean.tags).toMatchObject({ tenantId: "3f2b8a1e-9c4d-4e6f-8a7b-1c2d3e4f5a6b", clerkUserId: "user_2NNEqL2nrIRdJ194ndJqAnRNDrd", apiToken: REDACTED });
    expect(clean.contexts.trace).toMatchObject({ trace_id: "0123456789abcdef0123456789abcdef", data: { "url.full": "/c" } });
    expect(clean.contexts.trace).not.toHaveProperty("data.http.query");
    expect(clean.event_id).toBe("0123456789abcdef0123456789abcdef");
  });

  it("removes console and click breadcrumbs and reduces URLs to their path", () => {
    expect(clean.breadcrumbs).toEqual([
      { category: "fetch", data: { url: "/api/x", method: "POST" } },
      { category: "navigation", data: { from: "/a", to: "/c" } },
    ]);
  });

  it("does not mutate the original event", () => {
    expect((event.request as { cookies?: unknown }).cookies).toBeDefined();
    expect(event.user).toHaveProperty("email");
  });

  it("scrubs the spans of a transaction", () => {
    const transaction = {
      type: "transaction",
      spans: [{ description: "GET https://api.x/v1/orders?customer=maria@exemplo.com", span_id: "0123456789abcdef", data: { "http.query": "customer=maria", "url.full": "https://api.x/v1/orders?c=1" } }],
    } as unknown as object;
    const result = beforeSendTransaction(transaction) as unknown as { spans: Array<Record<string, unknown>> };
    expect(result.spans[0]).toMatchObject({ description: "GET https://api.x/v1/orders", span_id: "0123456789abcdef", data: { "url.full": "/v1/orders" } });
  });
});

describe("beforeSendError", () => {
  const event = { message: "x" } as ErrorEvent;

  it("drops expected noise and passes unexpected errors through the scrubber", () => {
    expect(beforeSendError(event, { originalException: new ApiError(404, "not_found", "nope") })).toBeNull();
    expect(beforeSendError(event, { originalException: nextError("NEXT_REDIRECT;push;/;307;") })).toBeNull();
    expect(beforeSendError({ message: "maria@exemplo.com" } as ErrorEvent, { originalException: new ApiError(500, "internal_error", "boom") })).toEqual({ message: "[REDACTED_EMAIL]" });
    expect(beforeSendError(event)).not.toBeNull();
  });

  it("drops the event instead of sending it unscrubbed when scrubbing fails", () => {
    const hostile = {
      get request(): never {
        throw new Error("boom");
      },
    } as unknown as ErrorEvent;
    expect(beforeSendError(hostile, { originalException: new Error("x") })).toBeNull();
    expect(beforeSendTransaction(hostile)).toBeNull();
  });
});
