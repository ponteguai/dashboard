import "server-only";
import { unstable_rethrow } from "next/navigation";
import { friendlyError, isApiError, apiFieldErrors, type ErrorContext } from "@/lib/api/errors";
import { fail, type ActionFailure } from "./result";

/** Converts anything thrown while talking to the API into a failed ActionResult (Next.js control-flow errors pass through). */
export function failureFromError(error: unknown, context: ErrorContext = {}): ActionFailure {
  unstable_rethrow(error);
  if (isApiError(error)) {
    const { message, detail } = friendlyError(error, context);
    const conflictField = error.code === "conflict" && context.conflict && context.conflictField ? { [context.conflictField]: message } : undefined;
    return fail(message, { detail, code: error.code, fieldErrors: conflictField ?? apiFieldErrors(error.message) });
  }
  console.error("Unexpected error in server action", error);
  return fail("Ocorreu um erro inesperado. Tente novamente.");
}

/** Runs the body of a mutation and maps API failures to `{ ok: false, error }`. `context` says what a 409 means here. */
export async function runAction<R extends { ok: true }>(body: () => Promise<R>, context: ErrorContext = {}): Promise<R | ActionFailure> {
  try {
    return await body();
  } catch (error) {
    return failureFromError(error, context);
  }
}
