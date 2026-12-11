"use client";

import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { validateFilters, type FilterRule } from "@/lib/domain/filters";

interface FilterFormProps extends Omit<React.FormHTMLAttributes<HTMLFormElement>, "method" | "noValidate" | "onSubmit"> {
  rules: readonly FilterRule[];
}

/**
 * GET filter form that checks its fields before navigating and says what is wrong (the inputs stay server-rendered
 * children). A valid form is submitted natively. The check runs in the capture phase so that a submit button listening on
 * the form (`FilterSubmitButton`) sees the prevented event and does not start its spinner.
 */
export function FilterForm({ rules, children, ...props }: FilterFormProps) {
  const ref = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    const markInvalid = (found: Record<string, string>) => {
      for (const element of Array.from(form.elements)) {
        if (!(element instanceof HTMLInputElement) || !element.name) continue;
        if (element.name in found) element.setAttribute("aria-invalid", "true");
        else element.removeAttribute("aria-invalid");
      }
    };
    const onSubmit = (event: Event) => {
      const values: Record<string, string> = {};
      for (const [key, value] of new FormData(form).entries()) if (typeof value === "string") values[key] = value;
      const found = validateFilters(values, rules);
      setErrors(found);
      markInvalid(found);
      const first = Object.keys(found)[0];
      if (!first) return;
      event.preventDefault();
      form.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]`)?.focus();
    };
    const onInput = (event: Event) => {
      const name = (event.target as HTMLInputElement).name;
      if (!name) return;
      setErrors((current) => {
        if (!(name in current)) return current;
        const { [name]: _removed, ...rest } = current;
        markInvalid(rest);
        return rest;
      });
    };
    form.addEventListener("submit", onSubmit, true);
    form.addEventListener("input", onInput);
    return () => {
      form.removeEventListener("submit", onSubmit, true);
      form.removeEventListener("input", onInput);
    };
  }, [rules]);

  const messages = Object.values(errors);
  return (
    <form ref={ref} method="get" noValidate {...props}>
      {messages.length > 0 ? (
        <Alert tone="danger" title="Revise os filtros" className="sm:col-span-full lg:col-span-full">
          <ul className="list-inside list-disc">
            {messages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      {children}
    </form>
  );
}
