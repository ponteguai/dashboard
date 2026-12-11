"use client";

import { Plus } from "lucide-react";
import { createStoreAction } from "@/app/(dashboard)/stores/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { createStoreSchema } from "@/lib/schemas/stores";
import { SlugField } from "./slug-field";

const validate = validateWith(createStoreSchema);

export function CreateStoreForm() {
  const action = useFormAction(createStoreAction);
  const form = useClientValidation(action, validate);
  const nameError = form.fieldError("name");

  return (
    <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Nova loja</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nome da loja" htmlFor="store-name" error={nameError} required>
            <Input {...fieldAria("store-name", { error: nameError })} name="name" maxLength={120} required autoComplete="off" />
          </FormField>
          <SlugField nameInputId="store-name" error={form.fieldError("slug")} />
          <div className="sm:col-span-2">
            <FormError state={form.state} />
          </div>
        </CardContent>
        <CardFooter>
          <SubmitButton pending={action.pending} pendingLabel="Criando…">
            <Plus aria-hidden="true" />
            Criar loja
          </SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}
