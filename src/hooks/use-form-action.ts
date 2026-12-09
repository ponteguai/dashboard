"use client";

import { useActionState, useCallback, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { fail, type ActionResult, type ActionSuccess, type FormState } from "@/lib/actions/result";
import { toast } from "./use-toast";

type FormAction<T extends object> = (previous: FormState<T>, formData: FormData) => Promise<ActionResult<T>>;

interface UseFormActionOptions<T extends object> {
  /** Called after a successful submit (after the toast). */
  onSuccess?: (result: ActionSuccess<T>) => void;
  /** Toast text when the action does not return its own `message`. */
  successMessage?: string;
  /** Clear the form after success (create forms that stay on the page). */
  resetOnSuccess?: boolean;
  /** Also toast failures (they are always shown inline by `<FormError />`). */
  toastOnError?: boolean;
}

/**
 * `useActionState` for Server Actions with the project conventions: values are kept when validation fails (no React 19
 * form reset), success shows a toast and follows `redirectTo`, failures expose `fieldErrors` per input.
 * Side effects run when the action settles (not in an effect), so they survive the form being re-mounted by the
 * page refresh that `revalidatePath` triggers.
 *
 * ```tsx
 * const form = useFormAction(saveAction, { successMessage: "Salvo!" });
 * <form onSubmit={form.onSubmit}>
 *   <FormField error={form.fieldError("name")} ...>
 *   <FormError state={form.state} />
 *   <SubmitButton pending={form.pending}>Salvar</SubmitButton>
 * </form>
 * ```
 */
export function useFormAction<T extends object = object>(action: FormAction<T>, options: UseFormActionOptions<T> = {}) {
  const router = useRouter();
  const formElement = useRef<HTMLFormElement | null>(null);
  const latest = useRef({ action, options, router });

  useEffect(() => {
    latest.current = { action, options, router };
  });

  const settle = useCallback(async (previous: FormState<T>, formData: FormData): Promise<ActionResult<T>> => {
    const { action: current, options: opts, router: nav } = latest.current;
    let result: ActionResult<T>;
    try {
      result = await current(previous, formData);
    } catch {
      result = fail("Não foi possível concluir a operação. Verifique sua conexão e tente novamente.");
    }

    if (result.ok) {
      const message = result.message ?? opts.successMessage;
      if (message) toast.success(message);
      if (opts.resetOnSuccess) formElement.current?.reset();
      opts.onSuccess?.(result);
      if (result.redirectTo) nav.push(result.redirectTo);
    } else if (opts.toastOnError) {
      toast.error(result.error, result.detail);
    }
    return result;
  }, []);

  const [state, dispatch, pending] = useActionState<FormState<T>, FormData>(settle, null);
  const [, startTransition] = useTransition();

  const onSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      formElement.current = event.currentTarget;
      const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
      const formData = new FormData(event.currentTarget, submitter);
      startTransition(() => dispatch(formData));
    },
    [dispatch],
  );

  const fieldError = useCallback((name: string): string | undefined => (state && !state.ok ? state.fieldErrors?.[name] : undefined), [state]);

  return { state, pending, onSubmit, fieldError };
}
