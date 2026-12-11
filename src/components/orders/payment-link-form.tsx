"use client";

import { useState } from "react";
import { ExternalLink, Link2 } from "lucide-react";
import { createPaymentLinkAction } from "@/app/(dashboard)/orders/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Select } from "@/components/ui/input";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { paymentLinkSchema } from "@/lib/schemas/orders";

const validatePaymentLink = validateWith(paymentLinkSchema);

const METHODS = [
  { value: "pix", label: "Pix" },
  { value: "credit_card", label: "Cartão de crédito" },
  { value: "boleto", label: "Boleto" },
] as const;

/** Creates (or returns the still-valid) Pagar.me payment link of the order. */
export function PaymentLinkForm({ orderId, existingUrl }: { orderId: string; existingUrl: string | null }) {
  const [methods, setMethods] = useState<string[]>(["pix", "credit_card", "boleto"]);
  const [open, setOpen] = useState(false);
  const action = useFormAction(createPaymentLinkAction, { successMessage: "Link de pagamento pronto." });
  const form = useClientValidation(action, validatePaymentLink);
  const url = action.state?.ok ? action.state.checkoutUrl : existingUrl;
  const methodsError = form.fieldError("acceptedMethods");
  const installmentsError = form.fieldError("maxInstallments");

  return (
    <div className="space-y-3">
      {url ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Link de pagamento</p>
          <div className="flex items-center gap-2">
            <input readOnly aria-label="Link de pagamento" value={url} onFocus={(event) => event.currentTarget.select()} className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-secondary/50 px-3 text-xs" />
            <CopyButton value={url} ariaLabel="Copiar link de pagamento" size="icon-sm" />
            <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Abrir link de pagamento em nova aba" className="inline-flex size-8 items-center justify-center rounded-md border border-input hover:bg-secondary">
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          </div>
        </div>
      ) : null}

      {open ? (
        <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate className="space-y-3 rounded-lg border border-border p-3">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="acceptedMethods" value={JSON.stringify(methods)} />
          <fieldset className="space-y-2" aria-describedby={methodsError ? "acceptedMethods-error" : undefined}>
            <legend className="text-sm font-medium">Formas de pagamento</legend>
            {METHODS.map((method) => (
              <label key={method.value} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={methods.includes(method.value)}
                  aria-invalid={methodsError ? true : undefined}
                  onChange={(event) => {
                    setMethods((current) => (event.target.checked ? [...current, method.value] : current.filter((value) => value !== method.value)));
                    form.clearError("acceptedMethods");
                  }}
                />
                {method.label}
              </label>
            ))}
            {methodsError ? <p id="acceptedMethods-error" role="alert" className="text-xs font-medium text-destructive">{methodsError}</p> : null}
          </fieldset>
          <FormField label="Parcelas (máximo)" htmlFor="maxInstallments" error={installmentsError}>
            <Select {...fieldAria("maxInstallments", { error: installmentsError })} name="maxInstallments" defaultValue="1">
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {index + 1}x
                </option>
              ))}
            </Select>
          </FormField>
          <FormError state={form.state} />
          <div className="flex gap-2">
            <SubmitButton size="sm" pending={action.pending} pendingLabel="Gerando…">
              <Link2 aria-hidden="true" />
              {url ? "Gerar / reutilizar link" : "Gerar link"}
            </SubmitButton>
            <Button size="sm" variant="ghost" disabled={action.pending} onClick={() => setOpen(false)}>
              Fechar
            </Button>
          </div>
        </form>
      ) : (
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Link2 aria-hidden="true" />
          {url ? "Opções do link" : "Criar link de pagamento"}
        </Button>
      )}
      <p className="text-xs text-muted-foreground">O link usa as credenciais do Pagar.me da loja e vale por 7 dias. Se ainda houver um link válido, ele é reaproveitado.</p>
    </div>
  );
}
