import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { account } from "@/lib/api/account";
import type { MeResponse, Role, UserTenant } from "@/lib/api/types";
import { can as roleCan, type Permission } from "./permissions";
import { resolveTenant, TENANT_COOKIE } from "./tenant";

export interface Session {
  user: MeResponse["user"];
  tenants: UserTenant[];
  tenant: UserTenant;
  role: Role;
  can: (permission: Permission) => boolean;
}

/** Cached for the duration of a request (layout and page share one `/v1/me` call). */
export const getMe = cache(() => account.me());

/**
 * The signed-in user, the tenants they belong to and the active one (cookie `tenant_id`, validated against the
 * user's tenants; defaults to the first). Redirects to `/onboarding` when the user has no company yet.
 */
export const getSession = cache(async (): Promise<Session> => {
  const me = await getMe();
  const cookieStore = await cookies();
  const tenant = resolveTenant(me.tenants, cookieStore.get(TENANT_COOKIE)?.value);
  if (!tenant) redirect("/onboarding");

  return {
    user: me.user,
    tenants: me.tenants,
    tenant,
    role: tenant.role,
    can: (permission) => roleCan(tenant.role, permission),
  };
});
