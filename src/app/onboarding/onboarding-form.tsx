"use client";

import { Building2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormError } from "@/components/forms/form-error";
import { useFormAction } from "@/hooks/use-form-action";
import { createTenantAction } from "./actions";

export function OnboardingForm() {
  const form = useFormAction(createTenantAction);
  const nameError = form.fieldError("name");

  return (
    <form onSubmit={form.onSubmit} className="space-y-4" noValidate>
      <FormField label="Nome da empresa" htmlFor="name" error={nameError} hint="Como sua empresa aparece para a equipe. Você pode alterar depois." required>
        <Input {...fieldAria("name", { hint: true, error: nameError })} name="name" placeholder="Ex.: Importados Silva" maxLength={120} autoFocus required />
      </FormField>
      <FormError state={form.state} />
      <SubmitButton pending={form.pending} pendingLabel="Criando…" className="w-full">
        <Building2 aria-hidden="true" />
        Criar empresa
      </SubmitButton>
    </form>
  );
}
