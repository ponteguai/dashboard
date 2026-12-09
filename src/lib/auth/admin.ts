import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { admin } from "@/lib/api/admin";
import type { AdminOverview } from "@/lib/api/types";
import { ADMIN_VISIBILITY_TTL_MS, classifyAdminProbe, createTtlCache } from "@/lib/domain/admin-access";

/** One `/v1/admin/overview` call per request: the admin layout (the gate) and the overview page share it. */
export const getAdminOverview = cache((): Promise<AdminOverview> => admin.overview());

/**
 * The gate of every `/admin` page: a live check with the user's bearer token and NO tenant header. Not an admin (403, or
 * 404 when no admin is configured at all) -> the plain 404 page, so the route is not revealed. Other failures (the API is
 * down) are rethrown instead of being mistaken for "not an admin".
 */
export const requireAdmin = cache(async (): Promise<AdminOverview> => {
  try {
    return await getAdminOverview();
  } catch (error) {
    if (classifyAdminProbe(error) === "not_admin") notFound();
    throw error;
  }
});

const visibility = createTtlCache<string, boolean>(ADMIN_VISIBILITY_TTL_MS);

/**
 * Whether to show the "Administração" link in the navigation: the same server check as the gate, remembered for a minute
 * per user (so ordinary users cost one cheap 403 a minute, and admins are not re-aggregated on every page). Only a
 * convenience for the link: `/admin` itself is always checked live. Failures hide the link.
 */
export const isPlatformAdmin = cache(async (userId: string): Promise<boolean> => {
  const known = visibility.get(userId);
  if (known !== undefined) return known;
  try {
    await getAdminOverview();
    visibility.set(userId, true);
    return true;
  } catch (error) {
    if (classifyAdminProbe(error) === "not_admin") visibility.set(userId, false);
    return false;
  }
});
