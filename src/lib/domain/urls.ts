export interface TrackingUrlConfig {
  /** Base URL of the storefront (path mode), e.g. `https://loja.exemplo.com.br`. */
  storefrontUrl?: string | null;
  /** Path template of the order page; `{token}` is replaced. */
  orderPath?: string | null;
}

export interface TrackingUrlInput {
  token: string;
  storeSlug: string;
  /** Active custom hostname of the store, if any. */
  customDomain?: string | null;
}

export const DEFAULT_ORDER_PATH = "/pedido/{token}";

const trimSlashes = (value: string) => value.replace(/^\/+|\/+$/g, "");

/**
 * Reads the storefront settings from the environment (server-side). Without an argument it reads the literal
 * `process.env.NEXT_PUBLIC_*` names, which Next inlines at build time: a dynamic `env[...]` read would not see them in a
 * container whose runtime environment lacks the build arguments.
 */
export function trackingUrlConfigFromEnv(env?: NodeJS.ProcessEnv): TrackingUrlConfig {
  if (env) {
    return { storefrontUrl: env.NEXT_PUBLIC_STOREFRONT_URL, orderPath: env.NEXT_PUBLIC_STOREFRONT_ORDER_PATH };
  }
  return {
    storefrontUrl: process.env.NEXT_PUBLIC_STOREFRONT_URL,
    orderPath: process.env.NEXT_PUBLIC_STOREFRONT_ORDER_PATH,
  };
}

/**
 * Public address of a store (no trailing slash). Resolution order:
 * 1. the store's active custom domain: `https://<domain>`
 * 2. platform path address (`NEXT_PUBLIC_STOREFRONT_URL`): `<url>/<slug>`
 * There is no platform subdomain. Returns null when nothing is configured.
 */
export function storefrontBaseUrl(input: { storeSlug: string; customDomain?: string | null }, config: TrackingUrlConfig): string | null {
  if (input.customDomain) return `https://${input.customDomain}`;
  const base = config.storefrontUrl?.trim().replace(/\/+$/, "");
  return base ? `${base}/${input.storeSlug}` : null;
}

/** Address of a store on the platform (path mode) without the scheme, e.g. `ponteguai.com.br/minha-loja`; null when unconfigured. */
export function platformAddressLabel(storeSlug: string, config: TrackingUrlConfig): string | null {
  return storefrontBaseUrl({ storeSlug }, config)?.replace(/^https?:\/\//, "") ?? null;
}

/**
 * Address the design studio embeds. It prefers the platform address (the origin the CSP `frame-src` allows) over the
 * store's custom domain; the custom domain is only used when no platform address is configured.
 */
export function previewBaseUrl(input: { storeSlug: string; customDomain?: string | null }, config: TrackingUrlConfig): string | null {
  return storefrontBaseUrl({ storeSlug: input.storeSlug }, config) ?? storefrontBaseUrl(input, config);
}

/** Customer-facing tracking link of an order: `<store address>/pedido/<token>` (path configurable). */
export function buildOrderTrackingUrl(input: TrackingUrlInput, config: TrackingUrlConfig): string | null {
  const template = config.orderPath?.trim() || DEFAULT_ORDER_PATH;
  const path = `/${trimSlashes(template.replace("{token}", encodeURIComponent(input.token)))}`;
  const base = storefrontBaseUrl({ storeSlug: input.storeSlug, customDomain: input.customDomain }, config);
  return base ? `${base}${path}` : null;
}

/** `<store address>?preview=<token>`: the real storefront showing an unsaved (or the saved) design. */
export function withPreviewToken(baseUrl: string, token: string): string {
  const url = new URL(baseUrl);
  url.searchParams.set("preview", token);
  return url.toString();
}

/** Only absolute https URLs (what the API accepts for logos and product images). */
export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * An image URL the API accepts: https, or (development only) http on localhost, which is where the API's local upload
 * adapter serves files from. In production it is exactly {@link isHttpsUrl}.
 */
export function isImageUrl(value: string, isDev: boolean = process.env.NODE_ENV !== "production"): boolean {
  if (isHttpsUrl(value)) return true;
  if (!isDev) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" && LOCAL_HOSTNAMES.has(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

/**
 * Normalizes an https origin (`https://shop.example.com`) as the API expects: no path, query, credentials or port-less
 * default. Returns null when the value is not a plain https origin.
 */
export function parseHttpsOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Hostname as the API expects it: no scheme, path, port or wildcard. */
export function normalizeHostnameInput(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
}
