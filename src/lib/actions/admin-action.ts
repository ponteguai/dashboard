import "server-only";
import { requireAdmin } from "@/lib/auth/admin";
import type { ErrorContext } from "@/lib/api/errors";
import type { ActionFailure } from "./result";
import { runAction } from "./run";

/**
 * Standard shape of a platform-admin mutation: re-checks the admin gate live (a Server Action is a public endpoint: the
 * page that rendered the button proves nothing), then runs the body. No tenant is involved: the admin API refuses a
 * tenant header and there is no impersonation. A non-admin gets the 404 page, like the screens.
 */
export async function withAdmin<R extends { ok: true }>(body: () => Promise<R>, context: ErrorContext = {}): Promise<R | ActionFailure> {
  return runAction(async () => {
    await requireAdmin();
    return body();
  }, context);
}
