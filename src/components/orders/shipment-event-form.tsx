"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { addShipmentEventAction } from "@/app/(dashboard)/orders/actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Button } from "@/components/ui/button";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Checkbox, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { addShipmentEventSchema } from "@/lib/schemas/orders";

const validateEvent = validateWith(addShipmentEventSchema);

/** Adds a manual entry to the shipment timeline. It never changes the shipment status (use "Editar envio" for that). */
export function ShipmentEventForm({ orderId, shipmentId }: { orderId: string; shipmentId: string }) {
  const [open, setOpen] = useState(false);
  const action = useFormAction(addShipmentEventAction, { successMessage: "Evento adicionado à linha do tempo.", onSuccess: () => setOpen(false) });
  const form = useClientValidation(action, validateEvent);
  const id = (name: string) => `evt-${shipmentId}-${name}`;
  const error = form.fieldError;

  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        Adicionar evento
      </Button>
    );
  }

  return (
    <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate aria-label="Adicionar evento ao envio" className="space-y-3 rounded-lg border border-border p-3">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="shipmentId" value={shipmentId} />
      <FormField label="O que aconteceu" htmlFor={id("description")} error={error("description")} required hint="Ex.: Objeto postado na agência, tentativa de entrega sem sucesso.">
        <Input {...fieldAria(id("description"), { hint: true, error: error("description") })} name="description" maxLength={500} required />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Local (opcional)" htmlFor={id("location")} error={error("location")}>
          <Input {...fieldAria(id("location"), { error: error("location") })} name="location" maxLength={200} placeholder="Ex.: Foz do Iguaçu/PR" />
        </FormField>
        <FormField label="Data e hora (opcional)" htmlFor={id("occurredAt")} error={error("occurredAt")} hint="Horário de Brasília. Em branco = agora.">
          <Input {...fieldAria(id("occurredAt"), { hint: true, error: error("occurredAt") })} name="occurredAt" type="datetime-local" />
        </FormField>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <Checkbox name="visibleToBuyer" defaultChecked className="mt-0.5" />
        <span>
          <span className="block font-medium">Mostrar ao comprador</span>
          <span className="text-muted-foreground">Aparece na página de acompanhamento do pedido. Desmarque para uma anotação interna.</span>
        </span>
      </label>
      <FormError state={form.state} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" disabled={action.pending} onClick={() => setOpen(false)}>
          Cancelar
        </Button>
        <SubmitButton size="sm" pending={action.pending} pendingLabel="Salvando…">
          Adicionar
        </SubmitButton>
      </div>
    </form>
  );
}
