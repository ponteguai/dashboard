"use client";

import { useRef, useState } from "react";
import { lookupPostalCodeAction } from "@/app/(dashboard)/orders/postal-code-actions";
import { useCepAutofill } from "@/components/forms/use-cep-autofill";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select } from "@/components/ui/input";
import type { ShippingAddress } from "@/lib/api/types";
import { BR_STATES } from "@/lib/domain/address";

interface AddressSectionProps {
  /** Prefix for element ids, unique per form on the page. */
  idPrefix: string;
  fieldError: (name: string) => string | undefined;
  /** Existing address (edit form). */
  defaultAddress?: ShippingAddress | null;
  /** Suggested recipient while the person has not typed one (the customer's name). */
  recipientFallback?: string | null;
  disabled?: boolean;
}

/**
 * "Endereço de entrega": pickup (no address) or delivery with the Brazilian address fields.
 * Posts `delivery=pickup|delivery` plus `recipientName`, `postalCode`, `street`, `number`, `complement`,
 * `neighborhood`, `city`, `state`. A complete CEP fills street, neighborhood, city and UF (`useCepAutofill`), never over
 * what the person typed; everything stays editable.
 */
export function AddressSection({ idPrefix, fieldError, defaultAddress = null, recipientFallback = null, disabled = false }: AddressSectionProps) {
  const [delivery, setDelivery] = useState(defaultAddress !== null);
  const numberRef = useRef<HTMLInputElement>(null);
  const postalCodeRef = useRef<HTMLInputElement>(null);
  const address = useCepAutofill({
    initialCep: defaultAddress?.postalCode,
    initial: defaultAddress ?? undefined,
    lookup: lookupPostalCodeAction,
    onFound: () => {
      const number = numberRef.current;
      const active = document.activeElement;
      // Only move on from the CEP field: never pull the cursor out of a field the person is typing in
      if (number && number.value.trim() === "" && (active === postalCodeRef.current || active === null || active === document.body)) number.focus();
    },
  });
  const [recipient, setRecipient] = useState(defaultAddress?.recipientName ?? "");
  const [recipientTouched, setRecipientTouched] = useState(defaultAddress !== null);
  const id = (name: string) => `${idPrefix}-${name}`;
  const error = (name: string) => fieldError(name);
  const cepAria = fieldAria(id("postalCode"), { error: error("postalCode") });
  const shownRecipient = recipientTouched ? recipient : (recipientFallback ?? "");

  return (
    <fieldset className="space-y-4" disabled={disabled}>
      <legend className="text-sm font-medium">Recebimento</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {[
          { value: "pickup", label: "Sem endereço agora", hint: "Retirada, ou o endereço é informado depois." },
          { value: "delivery", label: "Entrega no endereço", hint: "Informe quem recebe e o endereço completo." },
        ].map((option) => (
          <label key={option.value} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-light/40">
            <input
              type="radio"
              name="delivery"
              value={option.value}
              checked={(option.value === "delivery") === delivery}
              onChange={() => setDelivery(option.value === "delivery")}
              className="mt-0.5 accent-primary"
            />
            <span className="text-sm">
              <span className="block font-medium">{option.label}</span>
              <span className="text-muted-foreground">{option.hint}</span>
            </span>
          </label>
        ))}
      </div>

      {delivery ? (
        <div className="grid gap-4 sm:grid-cols-6">
          <FormField label="Nome de quem recebe" htmlFor={id("recipientName")} error={error("recipientName")} required className="sm:col-span-6">
            <Input
              {...fieldAria(id("recipientName"), { error: error("recipientName") })}
              name="recipientName"
              value={shownRecipient}
              maxLength={120}
              autoComplete="off"
              onChange={(event) => {
                setRecipientTouched(true);
                setRecipient(event.target.value);
              }}
            />
          </FormField>
          <FormField label="CEP" htmlFor={id("postalCode")} error={error("postalCode")} required className="sm:col-span-2">
            <Input
              {...cepAria}
              ref={postalCodeRef}
              aria-describedby={[cepAria["aria-describedby"], id("postalCode-status")].filter(Boolean).join(" ")}
              name="postalCode"
              value={address.cep}
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="00000-000"
              maxLength={9}
              onChange={(event) => address.onCepChange(event.target.value)}
            />
            <p id={id("postalCode-status")} role="status" aria-live="polite" className="min-h-4 text-xs text-muted-foreground">
              {address.message}
            </p>
          </FormField>
          <FormField label="Rua / logradouro" htmlFor={id("street")} error={error("street")} required className="sm:col-span-4">
            <Input {...fieldAria(id("street"), { error: error("street") })} name="street" value={address.values.street} onChange={(event) => address.setField("street", event.target.value)} maxLength={160} autoComplete="off" />
          </FormField>
          <FormField label="Número" htmlFor={id("number")} error={error("number")} hint="Use S/N se não houver." required className="sm:col-span-2">
            <Input {...fieldAria(id("number"), { hint: true, error: error("number") })} ref={numberRef} name="number" defaultValue={defaultAddress?.number} maxLength={20} autoComplete="off" />
          </FormField>
          <FormField label="Complemento" htmlFor={id("complement")} error={error("complement")} className="sm:col-span-4">
            <Input {...fieldAria(id("complement"), { error: error("complement") })} name="complement" defaultValue={defaultAddress?.complement ?? ""} maxLength={80} placeholder="Apto, bloco, referência" autoComplete="off" />
          </FormField>
          <FormField label="Bairro" htmlFor={id("neighborhood")} error={error("neighborhood")} required className="sm:col-span-3">
            <Input {...fieldAria(id("neighborhood"), { error: error("neighborhood") })} name="neighborhood" value={address.values.neighborhood} onChange={(event) => address.setField("neighborhood", event.target.value)} maxLength={80} autoComplete="off" />
          </FormField>
          <FormField label="Cidade" htmlFor={id("city")} error={error("city")} required className="sm:col-span-2">
            <Input {...fieldAria(id("city"), { error: error("city") })} name="city" value={address.values.city} onChange={(event) => address.setField("city", event.target.value)} maxLength={80} autoComplete="off" />
          </FormField>
          <FormField label="UF" htmlFor={id("state")} error={error("state")} required className="sm:col-span-1">
            <Select {...fieldAria(id("state"), { error: error("state") })} name="state" value={address.values.state} onChange={(event) => address.setField("state", event.target.value)}>
              <option value="" disabled>
                UF
              </option>
              {BR_STATES.map(([uf, name]) => (
                <option key={uf} value={uf} title={name}>
                  {uf}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
      ) : null}
    </fieldset>
  );
}
