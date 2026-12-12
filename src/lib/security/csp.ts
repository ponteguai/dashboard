/** Decodes the Clerk frontend API host out of a publishable key (`pk_test_<base64(host$)>`). */
export function clerkFrontendHost(publishableKey: string | undefined): string | null {
  if (!publishableKey) return null;
  const encoded = publishableKey.split("_").slice(2).join("_");
  if (!encoded) return null;
  try {
    const host = Buffer.from(encoded, "base64").toString("utf8").replace(/\$$/, "");
    return /^[a-z0-9.-]+$/i.test(host) ? host : null;
  } catch {
    return null;
  }
}

export interface CspOptions {
  isDev?: boolean;
  publishableKey?: string;
  /** `NEXT_PUBLIC_STOREFRONT_URL`: the storefront the design studio embeds in iframes (path mode). */
  storefrontUrl?: string;
  /** `NEXT_PUBLIC_STORAGE_ORIGIN`: where the browser PUTs uploaded images (e.g. `https://<project>.supabase.co`). */
  storageOrigin?: string;
  /** `NEXT_PUBLIC_SENTRY_DSN`: the ingest host the browser reports errors to is derived from it (`connect-src`). */
  sentryDsn?: string;
}

/** `https://host[:port]` of a configured URL, or null when it is missing/invalid (only http(s) can be framed). */
export function originOf(value: string | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

/** Where the design studio may embed the storefront. Without any configured storefront we cannot know: allow any https origin. */
export function storefrontFrameSources({ storefrontUrl }: Pick<CspOptions, "storefrontUrl">): string[] {
  const origin = originOf(storefrontUrl);
  return origin ? [origin] : ["https:"];
}

/**
 * Content-Security-Policy compatible with Next.js (inline bootstrap scripts), Clerk (hosted components, bot protection,
 * telemetry) and tenant-provided https images (product photos, logos). The browser never calls the API (Server Actions and
 * Server Components do), so `connect-src` does not list it. Only the configured storefront can be embedded.
 */
export function buildCsp({ isDev = false, publishableKey, storefrontUrl, storageOrigin, sentryDsn }: CspOptions = {}): string {
  const clerkHost = clerkFrontendHost(publishableKey);
  const clerkSources = ["https://*.clerk.accounts.dev", "https://*.clerk.com", ...(clerkHost ? [`https://${clerkHost}`] : [])];
  // Image uploads: the browser PUTs the file straight to the storage (connect-src) and shows it back (img-src: https: is
  // already allowed, but a development storage on http://localhost is not)
  const storage = originOf(storageOrigin);
  // Error reports: `https://<key>@<org>.ingest.sentry.io/<project>` -> its origin (the key is not part of an origin)
  const sentry = originOf(sentryDsn);

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : []), ...clerkSources, "https://challenges.cloudflare.com"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https:", ...(storage ? [storage] : []), ...(isDev ? ["http://localhost:*", "http://127.0.0.1:*"] : [])],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...clerkSources, "https://clerk-telemetry.com", ...(storage ? [storage] : []), ...(sentry ? [sentry] : []), ...(isDev ? ["ws:", "http://localhost:*"] : [])],
    "frame-src": [
      "'self'",
      ...clerkSources,
      "https://challenges.cloudflare.com",
      ...storefrontFrameSources({ storefrontUrl }),
      ...(isDev ? ["http://localhost:*", "http://127.0.0.1:*"] : []),
    ],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
  };

  return Object.entries(directives)
    .map(([name, values]) => `${name} ${[...new Set(values)].join(" ")}`)
    .join("; ");
}
