import type { UserTenant } from "@/lib/api/types";

export const TENANT_COOKIE = "tenant_id";

/** The tenant to act in: the one in the cookie when the user still belongs to it, otherwise the first one. */
export function resolveTenant(tenants: UserTenant[], cookieValue: string | undefined | null): UserTenant | null {
  if (tenants.length === 0) return null;
  return tenants.find((tenant) => tenant.tenantId === cookieValue) ?? tenants[0] ?? null;
}
