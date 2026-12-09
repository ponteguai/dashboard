"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult, ActionSuccess } from "@/lib/actions/result";
import { toast } from "./use-toast";

/**
 * For actions fired by a button (mark as paid, cancel, remove...) instead of a form: runs the Server Action in a
 * transition, toasts the outcome and exposes `pending`.
 */
export function useRunAction() {
  const [pending, startTransition] = useTransition();
  const [running, setRunning] = useState(false);
  const router = useRouter();
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(
    <T extends object>(action: () => Promise<ActionResult<T>>, options: { successMessage?: string; onSuccess?: (result: ActionSuccess<T>) => void } = {}) => {
      setRunning(true);
      startTransition(async () => {
        try {
          const result = await action();
          if (result.ok) {
            const message = result.message ?? options.successMessage;
            if (message) toast.success(message);
            options.onSuccess?.(result);
            if (result.redirectTo) router.push(result.redirectTo);
          } else {
            toast.error(result.error, result.detail);
          }
        } catch {
          toast.error("Ocorreu um erro inesperado. Tente novamente.");
        } finally {
          if (mounted.current) setRunning(false);
        }
      });
    },
    [router],
  );

  return { run, pending: pending || running };
}
