/** What a probe of `GET /v1/admin/overview` tells about the signed-in user. */
export type AdminProbe = "not_admin" | "unknown";

/**
 * Non-admins get 403 (admins configured) or 404 (no admin configured at all); 401 means no valid session. All of these
 * mean "not an admin" and must look the same to the person (a 404 page). Anything else (500, timeout, network) says
 * nothing about the user: do not remember it and do not reveal anything.
 */
export function classifyAdminProbe(error: unknown): AdminProbe {
  const status = typeof error === "object" && error !== null && "status" in error ? (error as { status: unknown }).status : null;
  return status === 401 || status === 403 || status === 404 ? "not_admin" : "unknown";
}

export interface TtlCache<K, V> {
  get(key: K): V | undefined;
  set(key: K, value: V): void;
  clear(): void;
}

/** Tiny in-memory cache with a time to live (per server instance), bounded so it can never grow without limit. */
export function createTtlCache<K, V>(ttlMs: number, now: () => number = Date.now, maxEntries = 1000): TtlCache<K, V> {
  const entries = new Map<K, { value: V; expiresAt: number }>();
  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now()) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value) {
      if (entries.size >= maxEntries && !entries.has(key)) {
        const oldest = entries.keys().next();
        if (!oldest.done) entries.delete(oldest.value);
      }
      entries.set(key, { value, expiresAt: now() + ttlMs });
    },
    clear() {
      entries.clear();
    },
  };
}

/** How long "is this user a platform admin" is remembered for the navigation link (the `/admin` pages always check live). */
export const ADMIN_VISIBILITY_TTL_MS = 60_000;
