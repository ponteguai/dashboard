import type { ApiError } from "@/lib/api/errors";

export function isTenantSuspended(error: unknown): error is ApiError {
  return error instanceof Error && error.name === "ApiError" && (error as ApiError).code === "tenant_suspended";
}

/** Paths a suspended tenant may still open: only billing status (`GET /v1/billing` is the one route the API leaves open). */
export function isAllowedWhenSuspended(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === "/settings/billing" || pathname.startsWith("/settings/billing/");
}

export interface SuspensionInfo {
  /** Text the platform admin wrote (one line, at most 300 characters). Plain text: React escapes it on render. */
  reason: string | null;
  /** ISO instant of the suspension. */
  suspendedAt: string | null;
}

/** `reason` and `suspendedAt` from `error.details` of the 403, tolerating anything else (older API, wrong types). */
export function suspensionInfo(error: Pick<ApiError, "details">): SuspensionInfo {
  const details = error.details ?? {};
  const reason = typeof details.reason === "string" ? details.reason.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  const at = typeof details.suspendedAt === "string" && !Number.isNaN(Date.parse(details.suspendedAt)) ? details.suspendedAt : null;
  return { reason: reason || null, suspendedAt: at };
}
