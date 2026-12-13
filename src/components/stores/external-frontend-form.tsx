"use client";

import { useRef, useState } from "react";
import { updateExternalFrontendAction } from "@/app/(dashboard)/stores/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import type { Store } from "@/lib/api/types";
import { externalFrontendSchema } from "@/lib/schemas/stores";
import { OriginsEditor } from "./origins-editor";

const validate = validateWith(externalFrontendSchema);

interface ExternalFrontendFormProps {
  store: Store;
  readOnly: boolean;
  /** Hostnames of the store's custom domains: they are removed when the store gets an external frontend. */
  domains?: string[];
}

/** Whether the submitted store address (the external frontend) is filled. */
function hasAddress(formData: FormData): boolean {
  return String(formData.get("externalFrontendUrl") ?? "").trim() !== "";
}

/** The store's own frontend: its address and the origins that are also allowed to call the API. */
export function ExternalFrontendForm({ store, readOnly, domains = [] }: ExternalFrontendFormProps) {
  const action = useFormAction(updateExternalFrontendAction, { successMessage: "Front externo salvo." });
  const form = useClientValidation(action, validate);
  const [confirmingDomains, setConfirmingDomains] = useState(false);
  const formElement = useRef<HTMLFormElement | null>(null);
  const removeDomains = useRef<HTMLInputElement>(null);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    const confirmed = removeDomains.current?.value === "1";
    const data = new FormData(event.currentTarget);
    // A store with an external frontend cannot keep custom domains: ask before the save removes them
    if (!confirmed && domains.length > 0 && hasAddress(data) && validate(data) === null) {
      event.preventDefault();
      formElement.current = event.currentTarget;
      setConfirmingDomains(true);
      return;
    }
    form.onSubmit(event);
    // The form data was read above: the flag must not stick to the next save
    if (removeDomains.current) removeDomains.current.value = "";
  }

  function confirmRemoval() {
    setConfirmingDomains(false);
    if (removeDomains.current) removeDomains.current.value = "1";
    formElement.current?.requestSubmit();
  }

  return (
    <form onSubmit={onSubmit} onChange={form.onChange} noValidate>
      <input type="hidden" name="storeId" value={store.id} />
      <input type="hidden" name="removeDomains" ref={removeDomains} defaultValue="" />
      <Card>
        <CardHeader className="sm:flex-col sm:items-start">
          <CardTitle>Integração com front externo</CardTitle>
          <CardDescription>Já publicou a loja em outro endereço? Informe-o aqui.</CardDescription>
        </CardHeader>
        <fieldset disabled={readOnly || action.pending} className="min-w-0">
          <CardContent className="space-y-4">
            <OriginsEditor defaultMain={store.externalFrontendUrl} defaultExtras={store.allowedOrigins} mainError={form.fieldError("externalFrontendUrl")} extrasError={form.fieldError("allowedOrigins")} />
            <FormError state={form.state} />
          </CardContent>
          {!readOnly ? (
            <CardFooter>
              <SubmitButton pending={action.pending} pendingLabel="Salvando…">
                Salvar front externo
              </SubmitButton>
            </CardFooter>
          ) : null}
        </fieldset>
      </Card>
      <ConfirmDialog
        open={confirmingDomains}
        onOpenChange={setConfirmingDomains}
        title="Remover os domínios personalizados?"
        description={
          <>
            Ao cadastrar um front externo, a Ponteguai deixa de exibir a loja no próprio site e ela não pode ter domínio personalizado. Os domínios abaixo serão <strong>removidos</strong> e deixam de responder; os registros DNS no seu provedor não são alterados.
            <ul className="mt-2 list-disc space-y-0.5 pl-5 font-medium">
              {domains.map((hostname) => (
                <li key={hostname} className="break-all">
                  {hostname}
                </li>
              ))}
            </ul>
          </>
        }
        confirmLabel="Remover domínios e salvar"
        destructive
        onConfirm={confirmRemoval}
      />
    </form>
  );
}
