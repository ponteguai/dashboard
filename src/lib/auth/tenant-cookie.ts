import "server-only";
import { cookies } from "next/headers";
import { TENANT_COOKIE } from "./tenant";

/** Remembers the active tenant. Only callable from Server Actions and Route Handlers. */
export async function setTenantCookie(tenantId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(TENANT_COOKIE, tenantId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
