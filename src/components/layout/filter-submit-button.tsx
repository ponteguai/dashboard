"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";

/**
 * Submit button of a plain GET filter form (a native navigation, so `useFormStatus` never reports pending): once the
 * form is submitted it shows a spinner and refuses a second click until the new page arrives (or is restored from cache).
 */
export function FilterSubmitButton({ children, disabled, ...props }: Omit<ButtonProps, "type">) {
  const ref = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onSubmit = (event: Event) => {
      if (!event.defaultPrevented) setPending(true);
    };
    const onPageShow = () => setPending(false);
    form.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      form.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  return (
    <Button ref={ref} type="submit" disabled={pending || disabled} aria-busy={pending} {...props}>
      {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
      {children}
    </Button>
  );
}
