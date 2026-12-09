import { describe, expect, it, vi } from "vitest";

// The middleware wrapper only matters for what it protects; the real Clerk runtime is not needed to read the matcher.
vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: (handler: unknown) => handler,
  createRouteMatcher: (patterns: string[]) => {
    const expressions = patterns.map((pattern) => new RegExp(`^${pattern}$`));
    return (request: { nextUrl: { pathname: string } }) => expressions.some((expression) => expression.test(request.nextUrl.pathname));
  },
}));

import { config } from "./proxy";

// Next compiles each matcher with path-to-regexp; for these patterns a plain anchored RegExp behaves the same
const matches = (path: string) => config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path));

describe("proxy matcher", () => {
  it("runs the Clerk middleware on pages and API routes", () => {
    for (const path of ["/", "/orders", "/orders/123", "/stores/abc", "/sign-in", "/api/other", "/trpc/x"]) expect(matches(path), path).toBe(true);
  });

  it("skips static files and Next internals", () => {
    for (const path of ["/_next/static/chunk.js", "/favicon.ico", "/logo.png", "/icon.svg"]) expect(matches(path), path).toBe(false);
  });

  it("lets the health probe through without the middleware (no session, no Clerk handshake)", () => {
    expect(matches("/api/health")).toBe(false);
    expect(matches("/api/healthz")).toBe(true);
  });
});

describe("proxy protection", () => {
  it("protects everything except the Clerk pages", async () => {
    const { default: handler } = (await import("./proxy")) as unknown as { default: (auth: { protect: () => Promise<void> }, request: { nextUrl: { pathname: string }; headers: Headers }) => Promise<void> };
    const protect = vi.fn(async () => undefined);
    await handler({ protect }, { nextUrl: { pathname: "/sign-in/factor-one" }, headers: new Headers() });
    await handler({ protect }, { nextUrl: { pathname: "/sign-up" }, headers: new Headers() });
    expect(protect).not.toHaveBeenCalled();
    await handler({ protect }, { nextUrl: { pathname: "/orders" }, headers: new Headers() });
    await handler({ protect }, { nextUrl: { pathname: "/invite" }, headers: new Headers() });
    expect(protect).toHaveBeenCalledTimes(2);
  });

  it("hands the current path to the layout as x-pathname, overwriting anything the client sent", async () => {
    const { default: handler } = (await import("./proxy")) as unknown as {
      default: (auth: { protect: () => Promise<void> }, request: { nextUrl: { pathname: string }; headers: Headers }) => Promise<Response>;
    };
    const response = await handler({ protect: async () => undefined }, { nextUrl: { pathname: "/settings/billing" }, headers: new Headers({ "x-pathname": "/spoofed" }) });
    // NextResponse.next({ request: { headers } }) forwards the modified request headers as x-middleware-request-* headers
    expect(response.headers.get("x-middleware-request-x-pathname")).toBe("/settings/billing");
    expect(response.headers.get("x-middleware-override-headers")).toContain("x-pathname");
  });
});
