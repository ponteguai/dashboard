"use client";

import { useState } from "react";
import { PackagePlus } from "lucide-react";
import { addShipmentAction } from "@/app/(dashboard)/orders/actions";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { CopyButton } from "@/components/ui/copy-button";
import { useFormAction } from "@/hooks/use-form-action";
import type { Carrier, ShippingAddress } from "@/lib/api/types";
import { addressLabelText, cityLine, formatCep, streetLine } from "@/lib/domain/address";
import { ShipmentFields } from "./shipment-fields";

export interface ShippableItem {
  id: string;
  description: string;
  /** Quantity not yet assigned to any active shipment. */
  remaining: number;
}

/** "Novo envio": pick quantities from what is still unallocated, then carrier, tracking and contact. */
export function AddShipmentForm({
  orderId,
  items,
  shipmentNumber,
  address = null,
  defaultContactName = null,
  carriers = [],
}: {
  orderId: string;
  items: ShippableItem[];
  shipmentNumber: number;
  /** Delivery address of the order, shown beside the form for reference. */
  address?: ShippingAddress | null;
  /** Pre-fills the shipment contact (the order's recipient). */
  defaultContactName?: string | null;
  /** Carrier catalog for the select (empty = free text only). */
  carriers?: Carrier[];
}) {
  const [open, setOpen] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const form = useFormAction(addShipmentAction, {
    successMessage: "Envio criado.",
    onSuccess: () => {
      setOpen(false);
      setQuantities({});
    },
  });

  const qty = (item: ShippableItem) => {
    const raw = quantities[item.id] ?? "0";
    return /^\d+$/.test(raw) ? Number(raw) : 0;
  };
  const over = items.some((item) => qty(item) > item.remaining);
  const selected = items.reduce((sum, item) => sum + qty(item), 0);
  const payload = JSON.stringify(items.map((item) => ({ orderItemId: item.id, quantity: qty(item) })).filter((entry) => entry.quantity > 0));

  if (!open) {
    return (
      <Button onClick={() => setOpen(true)}>
        <PackagePlus aria-hidden="true" />
        Novo envio
      </Button>
    );
  }

  return (
    <form onSubmit={form.onSubmit} noValidate aria-label="Novo envio">
      <Card className="border-primary/40">
        <CardHeader>
          <CardTitle>Novo envio (#{shipmentNumber})</CardTitle>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setQuantities(Object.fromEntries(items.map((item) => [item.id, String(item.remaining)])))}>
              Enviar tudo que resta
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setQuantities({})}>
              Limpar
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="items" value={payload} />

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Itens deste envio</legend>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {items.map((item) => {
                const value = qty(item);
                const invalid = value > item.remaining;
                return (
                  <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <label htmlFor={`ship-new-${item.id}`} className="block truncate text-sm font-medium">
                        {item.description}
                      </label>
                      <p className="text-xs text-muted-foreground">Restam {item.remaining} para enviar</p>
                    </div>
                    <div className="w-24 shrink-0">
                      <Input
                        id={`ship-new-${item.id}`}
                        inputMode="numeric"
                        value={quantities[item.id] ?? "0"}
                        aria-invalid={invalid ? true : undefined}
                        aria-label={`Quantidade de ${item.description}`}
                        onChange={(event) => setQuantities((current) => ({ ...current, [item.id]: event.target.value }))}
                        className="text-right tabular-nums"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
            {over ? (
              <p role="alert" className="mt-2 text-xs font-medium text-destructive">
                Alguma quantidade está acima do que resta para enviar.
              </p>
            ) : null}
            {form.fieldError("items") ? (
              <p role="alert" className="mt-2 text-xs font-medium text-destructive">
                {form.fieldError("items")}
              </p>
            ) : null}
          </fieldset>

          <div className="rounded-lg border border-border bg-secondary/40 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">Endereço de entrega do pedido</p>
              {address ? <CopyButton value={addressLabelText(address)} label="Copiar endereço" /> : null}
            </div>
            {address ? (
              <address className="mt-1 space-y-0.5 not-italic text-muted-foreground">
                <p className="text-foreground">{address.recipientName}</p>
                <p>{streetLine(address)}</p>
                <p>
                  {address.neighborhood} · {cityLine(address)} · CEP {formatCep(address.postalCode)}
                </p>
              </address>
            ) : (
              <p className="mt-1 text-muted-foreground">Nenhum endereço informado neste pedido. Preencha o contato abaixo ou edite o pedido.</p>
            )}
          </div>

          <ShipmentFields idPrefix="ship-new" fieldError={form.fieldError} carriers={carriers} defaults={{ contactName: defaultContactName }} />
          <FormError state={form.state} />
        </CardContent>
        <CardFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <SubmitButton pending={form.pending} pendingLabel="Criando…" disabled={over || selected === 0}>
            Criar envio
          </SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}
