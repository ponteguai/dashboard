"use client";

import { useState } from "react";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select } from "@/components/ui/input";
import type { ShippingAddress } from "@/lib/api/types";
import { BR_STATES, maskCep } from "@/lib/domain/address";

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
 * `neighborhood`, `city`, `state`. No postal-code lookup: everything is typed.
 */
export function AddressSection({ idPrefix, fieldError, defaultAddress = null, recipientFallback = null, disabled = false }: AddressSectionProps) {
  const [delivery, setDelivery] = useState(defaultAddress !== null);
  const [cep, setCep] = useState(defaultAddress ? maskCep(defaultAddress.postalCode) : "");
  const [recipient, setRecipient] = useState(defaultAddress?.recipientName ?? "");
  const [recipientTouched, setRecipientTouched] = useState(defaultAddress !== null);
  const id = (name: string) => `${idPrefix}-${name}`;
  const error = (name: string) => fieldError(name);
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
              {...fieldAria(id("postalCode"), { error: error("postalCode") })}
              name="postalCode"
              value={cep}
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="00000-000"
              maxLength={9}
              onChange={(event) => setCep(maskCep(event.target.value))}
            />
          </FormField>
          <FormField label="Rua / logradouro" htmlFor={id("street")} error={error("street")} required className="sm:col-span-4">
            <Input {...fieldAria(id("street"), { error: error("street") })} name="street" defaultValue={defaultAddress?.street} maxLength={160} autoComplete="off" />
          </FormField>
          <FormField label="Número" htmlFor={id("number")} error={error("number")} hint="Use S/N se não houver." required className="sm:col-span-2">
            <Input {...fieldAria(id("number"), { hint: true, error: error("number") })} name="number" defaultValue={defaultAddress?.number} maxLength={20} autoComplete="off" />
          </FormField>
          <FormField label="Complemento" htmlFor={id("complement")} error={error("complement")} className="sm:col-span-4">
            <Input {...fieldAria(id("complement"), { error: error("complement") })} name="complement" defaultValue={defaultAddress?.complement ?? ""} maxLength={80} placeholder="Apto, bloco, referência" autoComplete="off" />
          </FormField>
          <FormField label="Bairro" htmlFor={id("neighborhood")} error={error("neighborhood")} required className="sm:col-span-3">
            <Input {...fieldAria(id("neighborhood"), { error: error("neighborhood") })} name="neighborhood" defaultValue={defaultAddress?.neighborhood} maxLength={80} autoComplete="off" />
          </FormField>
          <FormField label="Cidade" htmlFor={id("city")} error={error("city")} required className="sm:col-span-2">
            <Input {...fieldAria(id("city"), { error: error("city") })} name="city" defaultValue={defaultAddress?.city} maxLength={80} autoComplete="off" />
          </FormField>
          <FormField label="UF" htmlFor={id("state")} error={error("state")} required className="sm:col-span-1">
            <Select {...fieldAria(id("state"), { error: error("state") })} name="state" defaultValue={defaultAddress?.state ?? ""}>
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
