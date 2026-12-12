import { describe, expect, it } from "vitest";
import { buildCsp, clerkFrontendHost, originOf } from "./csp";

describe("clerkFrontendHost", () => {
  it("decodes the frontend API host from a publishable key", () => {
    expect(clerkFrontendHost("pk_test_ZHVtbXkuY2xlcmsuYWNjb3VudHMuZGV2JA")).toBe("dummy.clerk.accounts.dev");
  });

  it("returns null for missing or malformed keys", () => {
    expect(clerkFrontendHost(undefined)).toBeNull();
    expect(clerkFrontendHost("pk_test")).toBeNull();
    expect(clerkFrontendHost("pk_test_@@@")).toBeNull();
  });
});

describe("buildCsp", () => {
  it("locks framing and forms down while allowing Clerk and https images", () => {
    const csp = buildCsp({ publishableKey: "pk_live_Y2xlcmsuZXhlbXBsby5jb20k" });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("https://clerk.exemplo.com");
    expect(csp).toContain("img-src 'self' data: blob: https:");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("only allows eval in development", () => {
    expect(buildCsp({ isDev: true })).toContain("'unsafe-eval'");
  });

  it("lets the design studio embed only the configured storefront, while the dashboard itself stays unframeable", () => {
    const csp = buildCsp({ storefrontUrl: "https://vitrine.exemplo.com.br/loja" });
    expect(frameSrc(csp)).toContain("https://vitrine.exemplo.com.br");
    expect(frameSrc(csp)).not.toMatch(/\*\.(?!clerk\.)/);
    expect(frameSrc(csp)).not.toMatch(/(^| )https:( |$)/);
    expect(frameSrc(csp)).not.toContain("localhost");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(frameSrc(buildCsp({ isDev: true, storefrontUrl: "http://localhost:3002" }))).toMatch(/http:\/\/localhost:3002 .*http:\/\/localhost:\*/);
  });

  it("falls back to any https frame only when no storefront is configured (a custom domain may be previewed)", () => {
    expect(frameSrc(buildCsp({}))).toMatch(/(^| )https:( |$)/);
    expect(frameSrc(buildCsp({ storefrontUrl: "not a url" }))).toMatch(/(^| )https:( |$)/);
  });

  it("allows what Clerk needs (hosted components, bot protection, telemetry) and nothing from the API", () => {
    const csp = buildCsp({ publishableKey: "pk_live_Y2xlcmsuZXhlbXBsby5jb20k" });
    expect(directive(csp, "script-src")).toContain("https://clerk.exemplo.com");
    expect(directive(csp, "script-src")).toContain("https://challenges.cloudflare.com");
    expect(directive(csp, "connect-src")).toContain("https://clerk-telemetry.com");
    expect(directive(csp, "worker-src")).toContain("blob:");
    expect(directive(csp, "connect-src")).not.toMatch(/localhost|ws:/);
  });
});

describe("storage origin for image uploads", () => {
  it("lets the browser PUT to the configured storage origin (connect-src) and show it back (img-src)", () => {
    const csp = buildCsp({ storageOrigin: "https://abcdefgh.supabase.co/storage/v1" });
    expect(directive(csp, "connect-src")).toContain("https://abcdefgh.supabase.co");
    expect(directive(csp, "connect-src")).not.toContain("/storage/v1");
    expect(directive(csp, "img-src")).toContain("https://abcdefgh.supabase.co");
    expect(directive(csp, "script-src")).not.toContain("supabase");
    expect(directive(csp, "frame-src")).not.toContain("supabase");
  });

  it("adds nothing without the variable (or with a junk value) and keeps connect-src free of wildcards", () => {
    for (const storageOrigin of [undefined, "", "javascript:alert(1)", "nope"]) {
      const csp = buildCsp({ storageOrigin });
      expect(directive(csp, "connect-src")).toBe(directive(buildCsp({}), "connect-src"));
    }
    expect(directive(buildCsp({ storageOrigin: "https://abc.supabase.co" }), "connect-src")).not.toMatch(/ https:( |$)/);
  });

  it("allows the local development storage (http://localhost) to be loaded as an image only in development", () => {
    expect(directive(buildCsp({ isDev: true }), "img-src")).toContain("http://localhost:*");
    expect(directive(buildCsp({}), "img-src")).not.toContain("localhost");
  });
});

describe("Sentry ingest origin for error reports", () => {
  it("derives the origin from the DSN (without the key or the project path) and adds it to connect-src only", () => {
    const csp = buildCsp({ sentryDsn: "https://0123abcd@o4500.ingest.us.sentry.io/4511" });
    expect(directive(csp, "connect-src")).toContain("https://o4500.ingest.us.sentry.io");
    expect(csp).not.toMatch(/0123abcd|\/4511/);
    for (const name of ["script-src", "frame-src", "img-src", "default-src"]) expect(directive(csp, name)).not.toContain("sentry");
    expect(directive(csp, "connect-src")).not.toMatch(/ https:( |$)/);
  });

  it("follows a self-hosted DSN and adds nothing without a DSN or with a junk value", () => {
    expect(directive(buildCsp({ sentryDsn: "https://k@errors.exemplo.com.br:8443/3" }), "connect-src")).toContain("https://errors.exemplo.com.br:8443");
    for (const sentryDsn of [undefined, "", "  ", "nope", "javascript:alert(1)"]) {
      expect(directive(buildCsp({ sentryDsn }), "connect-src")).toBe(directive(buildCsp({}), "connect-src"));
    }
  });
});

describe("storefront origins", () => {
  it("normalizes the configured URL to an origin and ignores anything that is not http(s)", () => {
    expect(originOf(" https://vitrine.exemplo.com.br/base/ ")).toBe("https://vitrine.exemplo.com.br");
    expect(originOf("http://localhost:3002")).toBe("http://localhost:3002");
    expect(originOf("javascript:alert(1)")).toBeNull();
    expect(originOf("")).toBeNull();
    expect(originOf(undefined)).toBeNull();
  });
});

function directive(csp: string, name: string): string {
  return csp.split("; ").find((part) => part.startsWith(`${name} `)) ?? "";
}
const frameSrc = (csp: string) => directive(csp, "frame-src");
