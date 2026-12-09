"use client";

import { Save } from "lucide-react";
import { updateShipmentAction } from "@/app/(dashboard)/orders/actions";
import { FormError } from "@/components/forms/form-error";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import type { Carrier, Shipment } from "@/lib/api/types";
import { allowedShipmentStatuses } from "@/lib/domain/orders";
import { SHIPMENT_STATUS } from "@/lib/domain/status";
import { ShipmentFields } from "./shipment-fields";

/** Edit form of one shipment. Only statuses allowed by the API state machine are offered. */
export function ShipmentEditForm({ orderId, shipment, carriers = [] }: { orderId: string; shipment: Shipment; carriers?: Carrier[] }) {
  const form = useFormAction(updateShipmentAction, { successMessage: "Envio atualizado." });
  const statusId = `ship-${shipment.id}-status`;
  const statusError = form.fieldError("status");

  return (
    <form onSubmit={form.onSubmit} noValidate className="space-y-4" aria-label="Editar envio">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="shipmentId" value={shipment.id} />
      <FormField label="Status do envio" htmlFor={statusId} error={statusError} hint="Só aparecem as mudanças permitidas a partir do status atual." className="sm:max-w-xs">
        <Select {...fieldAria(statusId, { hint: true, error: statusError })} name="status" defaultValue={shipment.status}>
          {allowedShipmentStatuses(shipment.status).map((status) => (
            <option key={status} value={status}>
              {SHIPMENT_STATUS[status].label}
              {status === shipment.status ? " (atual)" : ""}
            </option>
          ))}
        </Select>
      </FormField>
      <ShipmentFields idPrefix={`ship-${shipment.id}`} fieldError={form.fieldError} carriers={carriers} defaults={shipment} />
      <FormError state={form.state} />
      <div className="flex justify-end">
        <SubmitButton size="sm" pending={form.pending} pendingLabel="Salvando…">
          <Save aria-hidden="true" />
          Salvar envio
        </SubmitButton>
      </div>
    </form>
  );
}
