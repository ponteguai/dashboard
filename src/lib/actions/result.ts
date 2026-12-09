export type FieldErrors = Record<string, string>;

export interface ActionFailure {
  ok: false;
  /** Friendly pt-BR message. */
  error: string;
  /** Original API detail (usually English), when useful. */
  detail?: string;
  /** API error code (`plan_limit_reached`, `forbidden`, ...) so the UI can offer a next step. */
  code?: string;
  /** Per-field messages keyed by the form field name. */
  fieldErrors?: FieldErrors;
}

export type ActionSuccess<T extends object = object> = {
  ok: true;
  /** Toast text. */
  message?: string;
  /** Where the client should navigate after the toast. */
  redirectTo?: string;
} & T;

/** What every Server Action returns. `null` is the initial `useActionState` value (nothing submitted yet). */
export type ActionResult<T extends object = object> = ActionSuccess<T> | ActionFailure;
export type FormState<T extends object = object> = ActionResult<T> | null;

export function ok<T extends object = object>(data?: T & { message?: string; redirectTo?: string }): ActionSuccess<T> {
  return { ok: true, ...(data ?? {}) } as ActionSuccess<T>;
}

export function fail(error: string, extra: Omit<ActionFailure, "ok" | "error"> = {}): ActionFailure {
  return { ok: false, error, ...extra };
}
