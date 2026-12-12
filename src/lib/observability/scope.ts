import "server-only";
import * as Sentry from "@sentry/nextjs";

/**
 * Tags the current request's error reports with who and which company they happened to (the Clerk user id and the tenant
 * id: opaque ids, never e-mail, name or IP). Called where both are already at hand, so it costs nothing. Never throws.
 */
export function tagErrorScope({ userId, tenantId }: { userId?: string | null | undefined; tenantId?: string | undefined }): void {
  try {
    if (userId) Sentry.setUser({ id: userId });
    if (tenantId) Sentry.setTag("tenantId", tenantId);
  } catch {
    // Monitoring must never break a request
  }
}
