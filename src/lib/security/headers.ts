import { buildCsp, type CspOptions } from "./csp";

export interface SecurityHeader {
  key: string;
  value: string;
}

/** Response headers sent on every route (see `next.config.ts`). */
export function securityHeaders(options: CspOptions = {}): SecurityHeader[] {
  return [
    { key: "Content-Security-Policy", value: buildCsp(options) },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Legacy equivalent of `frame-ancestors 'none'` for old browsers
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
    // Keeps OAuth popups (Clerk social login) working while isolating the dashboard from other windows
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ];
}

/** The options `next.config.ts` passes: read once at build/start from the environment. */
export function cspOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): CspOptions {
  return {
    isDev: env.NODE_ENV !== "production",
    publishableKey: env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    storefrontUrl: env.NEXT_PUBLIC_STOREFRONT_URL,
    storageOrigin: env.NEXT_PUBLIC_STORAGE_ORIGIN,
    sentryDsn: env.NEXT_PUBLIC_SENTRY_DSN,
  };
}
