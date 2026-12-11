"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { updateOrderAction } from "@/app/(dashboard)/orders/actions";
import { FormError } from "@/components/forms/form-error";
import { usePendingReport } from "@/components/forms/use-pending-report";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import type { ShippingAddress } from "@/lib/api/types";
import { addressFormSchema } from "@/lib/schemas/address";
import { updateOrderSchema } from "@/lib/schemas/orders";
import { AddressSection } from "./address-section";

const validateEdit = validateWith(updateOrderSchema, addressFormSchema);

function EditForm({
  orderId,
  address,
  notes,
  customerName,
  onDone,
  onPendingChange,
}: {
  orderId: string;
  address: ShippingAddress | null;
  notes: string | null;
  customerName: string | null;
  onDone: () => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const action = useFormAction(updateOrderAction, { successMessage: "Pedido atualizado.", onSuccess: onDone });
  usePendingReport(action.pending, onPendingChange);
  const form = useClientValidation(action, validateEdit);
  const notesError = form.fieldError("notes");

  return (
    <form onSubmit={form.onSubmit} onChange={form.onChange} noValidate className="space-y-5">
      <input type="hidden" name="orderId" value={orderId} />
      <AddressSection idPrefix="edit-address" fieldError={form.fieldError} defaultAddress={address} recipientFallback={customerName} />
      <FormField label="Observações" htmlFor="edit-notes" error={notesError} hint="Visível apenas para a equipe. Deixe em branco para apagar.">
        <Textarea {...fieldAria("edit-notes", { hint: true, error: notesError })} name="notes" defaultValue={notes ?? ""} maxLength={2000} />
      </FormField>
      <FormError state={form.state} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={action.pending} onClick={onDone}>
          Cancelar
        </Button>
        <SubmitButton pending={action.pending} pendingLabel="Salvando…">
          Salvar
        </SubmitButton>
      </div>
    </form>
  );
}

interface EditOrderDialogProps {
  orderId: string;
  address: ShippingAddress | null;
  notes: string | null;
  customerName: string | null;
  /** false for cancelled/completed orders: the API rejects edits. */
  editable: boolean;
  label?: string;
}

/** Edit delivery address and notes (`PATCH /orders/:id`). Disabled, with the reason, once the order is closed. */
export function EditOrderDialog({ orderId, address, notes, customerName, editable, label = "Editar" }: EditOrderDialogProps) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  return (
    <>
      <Button variant="outline" size="sm" disabled={!editable} aria-describedby={editable ? undefined : "order-locked-reason"} onClick={() => setOpen(true)}>
        <Pencil aria-hidden="true" />
        {label}
      </Button>
      {!editable ? (
        <span id="order-locked-reason" className="sr-only">
          Pedidos cancelados ou concluídos não podem ser alterados.
        </span>
      ) : null}
      <Dialog open={open} onOpenChange={(next) => !submitting && setOpen(next)}>
        <DialogContent className="w-[min(94vw,44rem)]">
          <DialogHeader title="Endereço de entrega e observações" description="O endereço é de quem recebe a mercadoria, que nem sempre é quem comprou." />
          {open ? <EditForm orderId={orderId} address={address} notes={notes} customerName={customerName} onDone={() => setOpen(false)} onPendingChange={setSubmitting} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
