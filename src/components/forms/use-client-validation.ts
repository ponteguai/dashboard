"use client";

import { useCallback, useState } from "react";
import type { z } from "zod";
import { mergeFailures, parseForm } from "@/lib/actions/form";
import type { ActionFailure, FormState } from "@/lib/actions/result";

/** Runs the same zod schemas the Server Action uses against the form data; `null` when everything is valid. */
export function validateWith(...schemas: z.ZodType[]): (formData: FormData) => ActionFailure | null {
  return (formData) => {
    const failures = schemas.flatMap((schema) => {
      const result = parseForm(schema, formData);
      return result.success ? [] : [result.failure];
    });
    return failures.length > 0 ? mergeFailures(...failures) : null;
  };
}

interface FormLike<T extends object> {
  pending?: boolean;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  fieldError: (name: string) => string | undefined;
  state: FormState<T>;
}

/**
 * Validates before the Server Action runs: invalid input never leaves the browser, the field messages come from the
 * server schemas (pt-BR) and the first invalid control is focused. Server errors keep flowing through `form`.
 *
 * ```tsx
 * const form = useFormAction(saveAction);
 * const validated = useClientValidation(form, validateWith(saveSchema));
 * <form onSubmit={validated.onSubmit} onChange={validated.onChange} noValidate>
 *   <FormField error={validated.fieldError("name")} ...>
 *   <FormError state={validated.state} />
 * ```
 */
export function useClientValidation<T extends object>(form: FormLike<T>, validate: (formData: FormData) => ActionFailure | null) {
  const [failure, setFailure] = useState<ActionFailure | null>(null);

  const onSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      const formElement = event.currentTarget;
      if (form.pending) {
        // Enter in a field must not start a second submission while the first one runs
        event.preventDefault();
        return;
      }
      const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
      const result = validate(new FormData(formElement, submitter));
      if (result) {
        event.preventDefault();
        setFailure(result);
        requestAnimationFrame(() => formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
        return;
      }
      setFailure(null);
      form.onSubmit(event);
    },
    [form, validate],
  );

  // Editing a field clears its message (the control may be a visible input paired with a hidden one that carries the value)
  const onChange = useCallback((event: React.FormEvent<HTMLFormElement>) => {
    const target = event.target as HTMLInputElement;
    const names = [target.name, target.parentElement?.querySelector<HTMLInputElement>('input[type="hidden"][name]')?.name].filter(Boolean) as string[];
    setFailure((current) => {
      if (!current?.fieldErrors || !names.some((name) => name in (current.fieldErrors ?? {}))) return current;
      const fieldErrors = { ...current.fieldErrors };
      for (const name of names) delete fieldErrors[name];
      return { ...current, fieldErrors };
    });
  }, []);

  const clearError = useCallback((name: string) => {
    setFailure((current) => {
      if (!current?.fieldErrors || !(name in current.fieldErrors)) return current;
      const fieldErrors = { ...current.fieldErrors };
      delete fieldErrors[name];
      return { ...current, fieldErrors };
    });
  }, []);

  const fieldError = useCallback((name: string) => (failure ? failure.fieldErrors?.[name] : form.fieldError(name)), [failure, form]);

  return { onSubmit, onChange, clearError, fieldError, state: (failure ? null : form.state) as FormState<T> };
}
