"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "./button";

interface SubmitButtonProps extends ButtonProps {
  /** Pass `useFormAction().pending`; without it the button reads the native `<form action>` status. */
  pending?: boolean;
  pendingLabel?: string;
}

/** Submit button that disables itself and shows a spinner while its form's action runs. */
export function SubmitButton({ children, disabled, pending, pendingLabel, ...props }: SubmitButtonProps) {
  const status = useFormStatus();
  const isPending = pending ?? status.pending;
  return (
    <Button type="submit" disabled={isPending || disabled} aria-busy={isPending} {...props}>
      {isPending ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
      {isPending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
