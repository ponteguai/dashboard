import { MapPin } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import type { ShippingAddress } from "@/lib/api/types";
import { addressLabelText, cityLine, formatCep, streetLine } from "@/lib/domain/address";
import { EditOrderDialog } from "./edit-order-dialog";

interface OrderAddressCardProps {
  orderId: string;
  address: ShippingAddress | null;
  notes: string | null;
  customerName: string | null;
  /** The person may edit orders (permission). */
  canWrite: boolean;
  /** The order is still open (not cancelled/completed). */
  open: boolean;
}

/** Delivery address of the order, formatted like a shipping label, with copy and edit. */
export function OrderAddressCard({ orderId, address, notes, customerName, canWrite, open }: OrderAddressCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Entrega</CardTitle>
        {canWrite ? <EditOrderDialog orderId={orderId} address={address} notes={notes} customerName={customerName} editable={open} label={address ? "Editar" : "Informar endereço"} /> : null}
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {address ? (
          <>
            <address className="space-y-0.5 not-italic">
              <p className="flex items-center gap-2 font-medium">
                <MapPin aria-hidden="true" className="size-4 text-muted-foreground" />
                {address.recipientName}
              </p>
              <p>{streetLine(address)}</p>
              <p>{address.neighborhood}</p>
              <p>{cityLine(address)}</p>
              <p>CEP {formatCep(address.postalCode)}</p>
            </address>
            <CopyButton value={addressLabelText(address)} label="Copiar endereço" />
          </>
        ) : (
          <p className="text-muted-foreground">Sem endereço de entrega (retirada ou ainda não informado).</p>
        )}
        {canWrite && !open ? <p className="text-xs text-muted-foreground">Pedidos cancelados ou concluídos não podem mais ser alterados.</p> : null}
      </CardContent>
    </Card>
  );
}
