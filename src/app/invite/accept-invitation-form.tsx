"use client";

import { MailCheck } from "lucide-react";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormError } from "@/components/forms/form-error";
import { useFormAction } from "@/hooks/use-form-action";
import { acceptInvitationAction } from "./actions";

export function AcceptInvitationForm({ token }: { token: string }) {
  const form = useFormAction(acceptInvitationAction);

  return (
    <form onSubmit={form.onSubmit} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <FormError state={form.state} />
      <SubmitButton pending={form.pending} pendingLabel="Aceitando…" className="w-full">
        <MailCheck aria-hidden="true" />
        Aceitar convite
      </SubmitButton>
    </form>
  );
}
