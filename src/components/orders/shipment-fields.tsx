"use client";

import { useState } from "react";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import type { Carrier } from "@/lib/api/types";
import { carrierOptions, carrierSelection, checkTrackingCode, OTHER_CARRIER } from "@/lib/domain/carriers";

interface ShipmentFieldsProps {
  /** Prefix for element ids, unique per form on the page. */
  idPrefix: string;
  fieldError: (name: string) => string | undefined;
  /** The carrier catalog (`GET /v1/carriers`); empty when it could not be loaded: only free text is offered then. */
  carriers: Carrier[];
  defaults?: {
    carrier?: string | null;
    carrierCode?: string | null;
    trackingCode?: string | null;
    estimatedDeliveryDate?: string | null;
    contactName?: string | null;
    contactPhone?: string | null;
    notes?: string | null;
  };
}

/**
 * Carrier (catalog select or free text), tracking code with a format check, estimate, contact and notes: shared by the
 * "new shipment" and "edit shipment" forms. Carrier integration is manual today: the format check only helps typing.
 */
export function ShipmentFields({ idPrefix, fieldError, carriers, defaults = {} }: ShipmentFieldsProps) {
  const id = (name: string) => `${idPrefix}-${name}`;
  const error = (name: string) => fieldError(name);
  const [selection, setSelection] = useState(() => carrierSelection(defaults, carriers));
  const [tracking, setTracking] = useState(defaults.trackingCode ?? "");
  const [force, setForce] = useState(false);

  const carrier = carriers.find((candidate) => candidate.code === selection) ?? null;
  const check = checkTrackingCode(tracking, carrier);
  const trackingError = error("trackingCode");
  // The API judges the format too: when it flagged the code, the override must be offered even if the catalog failed to load
  const serverFlagged = Boolean(trackingError && /usar mesmo assim/i.test(trackingError));
  const askForce = check.state === "mismatch" || serverFlagged;
  const freeText = selection === OTHER_CARRIER;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <FormField label="Transportadora" htmlFor={id("carrierCode")} error={error("carrierCode")} hint="Escolha da lista ou use “Outra”. Obrigatória para marcar como postado.">
        <Select
          {...fieldAria(id("carrierCode"), { hint: true, error: error("carrierCode") })}
          name="carrierCode"
          value={selection}
          onChange={(event) => {
            setSelection(event.target.value);
            setForce(false);
          }}
        >
          {carrierOptions(carriers).map((option) => (
            <option key={option.value || "outra"} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </FormField>

      {freeText ? (
        <FormField label="Nome da transportadora" htmlFor={id("carrier")} error={error("carrier")}>
          <Input {...fieldAria(id("carrier"), { error: error("carrier") })} name="carrier" defaultValue={defaults.carrierCode ? "" : (defaults.carrier ?? "")} maxLength={100} placeholder="Ex.: Transportadora Silva" />
        </FormField>
      ) : (
        <>
          {/* A catalog carrier: the API fills the name from the code, so an old free-text name is cleared */}
          <input type="hidden" name="carrier" value="" />
          <div className="hidden sm:block" />
        </>
      )}

      <div className="sm:col-span-2">
        <FormField
          label="Código de rastreio"
          htmlFor={id("trackingCode")}
          error={askForce ? undefined : trackingError}
          hint={
            carrier?.codeExample
              ? `Exemplo (${carrier.displayName}): ${carrier.codeExample}. Espaços são removidos.`
              : "3 a 64 caracteres: letras, números, ponto, hífen e sublinhado. Espaços são removidos."
          }
        >
          <Input
            {...fieldAria(id("trackingCode"), { hint: true, error: askForce ? "format" : trackingError })}
            name="trackingCode"
            value={tracking}
            onChange={(event) => {
              setTracking(event.target.value);
              setForce(false);
            }}
            maxLength={80}
            autoCapitalize="characters"
            spellCheck={false}
          />
        </FormField>
        {check.state === "ok" && check.normalized !== tracking.trim() ? <p className="mt-1 text-xs text-muted-foreground">Será salvo como {check.normalized}.</p> : null}
        {askForce ? (
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
            <p>
              {check.state === "mismatch"
                ? `Este código não parece ser de ${check.carrierName}${check.example ? ` (exemplo: ${check.example})` : ""}.`
                : (trackingError ?? "O código não parece estar no formato da transportadora.")}{" "}
              Confira antes de salvar. Os formatos variam e você pode salvar mesmo assim.
            </p>
            <label className="mt-2 flex items-center gap-2 font-medium">
              <Checkbox name="force" checked={force} onChange={(event) => setForce(event.target.checked)} />
              Usar mesmo assim
            </label>
          </div>
        ) : null}
      </div>

      <FormField label="Previsão de entrega" htmlFor={id("estimatedDeliveryDate")} error={error("estimatedDeliveryDate")}>
        <Input {...fieldAria(id("estimatedDeliveryDate"), { error: error("estimatedDeliveryDate") })} name="estimatedDeliveryDate" type="date" defaultValue={defaults.estimatedDeliveryDate ?? ""} />
      </FormField>
      <FormField label="Contato para a entrega" htmlFor={id("contactName")} error={error("contactName")}>
        <Input {...fieldAria(id("contactName"), { error: error("contactName") })} name="contactName" defaultValue={defaults.contactName ?? ""} maxLength={200} autoComplete="off" />
      </FormField>
      <FormField label="Telefone do contato" htmlFor={id("contactPhone")} error={error("contactPhone")}>
        <Input {...fieldAria(id("contactPhone"), { error: error("contactPhone") })} name="contactPhone" type="tel" defaultValue={defaults.contactPhone ?? ""} maxLength={20} placeholder="+55 11 91234-5678" autoComplete="off" />
      </FormField>
      <FormField label="Observações" htmlFor={id("notes")} error={error("notes")} className="sm:col-span-2">
        <Textarea {...fieldAria(id("notes"), { error: error("notes") })} name="notes" defaultValue={defaults.notes ?? ""} maxLength={2000} rows={2} />
      </FormField>
    </div>
  );
}
