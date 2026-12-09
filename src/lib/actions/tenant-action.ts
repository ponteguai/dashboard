import "server-only";
import { ApiError, type ErrorContext } from "@/lib/api/errors";
import { getSession, type Session } from "@/lib/auth/session";
import type { Permission } from "@/lib/auth/permissions";
import type { ActionFailure } from "./result";
import { runAction } from "./run";

/**
 * Standard shape of a tenant-scoped mutation: resolves the session, checks the permission (a UX guard; the API is the
 * real enforcement) and maps API errors to a failed result. Pass `context.conflict` (see `CONFLICT_MESSAGES`) when the
 * action can hit a unique constraint, so a 409 says what actually clashed.
 */
export async function withTenant<R extends { ok: true }>(
  permission: Permission,
  body: (context: { tenantId: string; session: Session }) => Promise<R>,
  context: ErrorContext = {},
): Promise<R | ActionFailure> {
  return runAction(async () => {
    const session = await getSession();
    if (!session.can(permission)) throw new ApiError(403, "forbidden", "Missing permission");
    return body({ tenantId: session.tenant.tenantId, session });
  }, context);
}
