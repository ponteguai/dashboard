import { describe, expect, it } from "vitest";
import { cspOptionsFromEnv, securityHeaders } from "./headers";

const asMap = (headers: Array<{ key: string; value: string }>) => Object.fromEntries(headers.map(({ key, value }) => [key, value]));

describe("securityHeaders", () => {
  const headers = asMap(securityHeaders({ publishableKey: "pk_test_ZHVtbXkuY2xlcmsuYWNjb3VudHMuZGV2JA", storefrontUrl: "https://vitrine.exemplo.com.br" }));

  it("sends the baseline hardening headers", () => {
    expect(headers["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toMatch(/camera=\(\).*microphone=\(\).*geolocation=\(\)/);
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin-allow-popups");
  });

  it("includes the CSP built from the options, with no duplicated header", () => {
    expect(securityHeaders().map((header) => header.key).sort()).toEqual([...new Set(securityHeaders().map((header) => header.key))].sort());
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(headers["Content-Security-Policy"]).toContain("https://dummy.clerk.accounts.dev");
    expect(headers["Content-Security-Policy"]).toContain("https://vitrine.exemplo.com.br");
  });
});

describe("cspOptionsFromEnv", () => {
  it("reads the Clerk key and the storefront and storage settings; development unless NODE_ENV is production", () => {
    const env = {
      NODE_ENV: "production",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk",
      NEXT_PUBLIC_STOREFRONT_URL: "https://v.com",
      NEXT_PUBLIC_STOREFRONT_SUBDOMAIN_DOMAIN: "legacy.com",
      NEXT_PUBLIC_STORAGE_ORIGIN: "https://abc.supabase.co",
      NEXT_PUBLIC_SENTRY_DSN: "https://key@o1.ingest.sentry.io/2",
    } as NodeJS.ProcessEnv;
    expect(cspOptionsFromEnv(env)).toEqual({
      isDev: false,
      publishableKey: "pk",
      storefrontUrl: "https://v.com",
      storageOrigin: "https://abc.supabase.co",
      sentryDsn: "https://key@o1.ingest.sentry.io/2",
    });
    expect(cspOptionsFromEnv({ NODE_ENV: "development" } as NodeJS.ProcessEnv).isDev).toBe(true);
  });
});
