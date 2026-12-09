import { z } from "zod";
import { fail, type ActionFailure } from "./result";

// Validation messages that zod generates itself come out in Portuguese
z.config(z.locales.pt());

/** FormData -> plain object. Repeated keys keep the last value; files are ignored. */
export function formDataToObject(formData: FormData): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") result[key] = value;
  }
  return result;
}

export function failureFromZod(error: z.ZodError): ActionFailure {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_";
    if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
  }
  return fail("Revise os campos destacados e tente novamente.", { fieldErrors });
}

export type ParsedForm<T> = { success: true; data: T } | { success: false; failure: ActionFailure };

/** Combines the failures of several schemas validated against the same form into one (field errors merged). */
export function mergeFailures(...failures: ActionFailure[]): ActionFailure {
  const fieldErrors: Record<string, string> = {};
  for (const failure of failures) {
    for (const [key, message] of Object.entries(failure.fieldErrors ?? {})) if (!(key in fieldErrors)) fieldErrors[key] = message;
  }
  return fail("Revise os campos destacados e tente novamente.", { fieldErrors });
}

/** Validates a submitted form against a zod schema, returning per-field pt-BR errors on failure. */
export function parseForm<S extends z.ZodType>(schema: S, formData: FormData): ParsedForm<z.output<S>> {
  const result = schema.safeParse(formDataToObject(formData));
  if (result.success) return { success: true, data: result.data };
  return { success: false, failure: failureFromZod(result.error) };
}
