"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { SubmitButton } from "@/components/ui/submit-button";

interface SearchFormProps {
  /** Page the filters belong to (`/orders`). Filters are sent as query params, starting again from the first page. */
  action: string;
  label: string;
  className?: string;
  /** Inputs, rendered by the page. */
  children: React.ReactNode;
  submitLabel: string;
  pendingLabel: string;
  /** Extra controls after the submit button (the "Limpar" link). */
  extra?: React.ReactNode;
}

/** GET filter form that navigates in a transition, so the button shows a spinner and is disabled while the list loads. */
export function SearchForm({ action, label, className, children, submitLabel, pendingLabel, extra }: SearchFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget).entries()) {
      if (typeof value === "string" && value.trim() !== "") params.append(key, value.trim());
    }
    const query = params.toString();
    startTransition(() => router.push(query ? `${action}?${query}` : action));
  }

  return (
    <form method="get" action={action} role="search" aria-label={label} aria-busy={pending} onSubmit={onSubmit} className={className}>
      {children}
      <div className="flex gap-2">
        <SubmitButton variant="secondary" pending={pending} pendingLabel={pendingLabel}>
          <Search aria-hidden="true" />
          {submitLabel}
        </SubmitButton>
        {extra}
      </div>
    </form>
  );
}
