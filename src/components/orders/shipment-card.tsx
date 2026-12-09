import { CalendarClock, ExternalLink, Phone, Truck, User } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import type { Carrier, Order, Shipment, ShipmentEvent } from "@/lib/api/types";
import { safeTrackingUrl } from "@/lib/domain/carriers";
import { isShipmentFinal } from "@/lib/domain/orders";
import { formatCalendarDate, formatDateTime } from "@/lib/format/date";
import { ShipmentEditForm } from "./shipment-edit-form";
import { ShipmentEventForm } from "./shipment-event-form";
import { ShipmentTimeline } from "./shipment-timeline";

interface ShipmentCardProps {
  order: Pick<Order, "id" | "items">;
  shipment: Shipment;
  number: number;
  canEdit: boolean;
  /** Needs `orders:write`: the API's permission for manual timeline entries. */
  canAddEvent?: boolean;
  carriers?: Carrier[];
  events?: ShipmentEvent[];
}

/** One shipment: status, carrier/tracking summary, what ships in it, its timeline and (when allowed) its edit form. */
export function ShipmentCard({ order, shipment, number, canEdit, canAddEvent = false, carriers = [], events = [] }: ShipmentCardProps) {
  const descriptions = new Map(order.items.map((item) => [item.id, item.description]));
  const final = isShipmentFinal(shipment.status);
  const trackingUrl = safeTrackingUrl(shipment.trackingUrl);

  return (
    <Card id={`envio-${shipment.id}`} className={shipment.status === "cancelled" ? "opacity-70" : undefined}>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Truck aria-hidden="true" className="size-4 text-muted-foreground" />
          <CardTitle>Envio {number}</CardTitle>
          <StatusBadge kind="shipment" status={shipment.status} />
        </div>
        <p className="text-xs text-muted-foreground">Atualizado em {formatDateTime(shipment.updatedAt)}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Itens neste envio</h3>
            <ul className="space-y-1 text-sm">
              {shipment.items.map((item) => (
                <li key={item.orderItemId} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">{descriptions.get(item.orderItemId) ?? "Item removido"}</span>
                  <span className="shrink-0 font-medium tabular-nums">× {item.quantity}</span>
                </li>
              ))}
            </ul>
          </div>
          <dl className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <dt className="sr-only">Transportadora</dt>
              <Truck aria-hidden="true" className="size-4 text-muted-foreground" />
              <dd>{shipment.carrier ?? <span className="text-muted-foreground">Transportadora não informada</span>}</dd>
            </div>
            <div className="flex items-center gap-2">
              <dt className="text-muted-foreground">Rastreio:</dt>
              <dd className="flex items-center gap-2">
                {shipment.trackingCode ? (
                  <>
                    <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">{shipment.trackingCode}</code>
                    <CopyButton value={shipment.trackingCode} ariaLabel="Copiar código de rastreio" size="icon-sm" />
                    {trackingUrl ? (
                      <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                        Rastrear
                        <ExternalLink aria-hidden="true" className="size-3" />
                        <span className="sr-only"> no site da transportadora (abre em nova aba)</span>
                      </a>
                    ) : null}
                  </>
                ) : (
                  <span className="text-muted-foreground">sem código</span>
                )}
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <dt className="sr-only">Previsão de entrega</dt>
              <CalendarClock aria-hidden="true" className="size-4 text-muted-foreground" />
              <dd>Previsão: {formatCalendarDate(shipment.estimatedDeliveryDate)}</dd>
            </div>
            {shipment.contactName || shipment.contactPhone ? (
              <div className="flex items-center gap-2">
                <dt className="sr-only">Contato</dt>
                {shipment.contactName ? <User aria-hidden="true" className="size-4 text-muted-foreground" /> : <Phone aria-hidden="true" className="size-4 text-muted-foreground" />}
                <dd>{[shipment.contactName, shipment.contactPhone].filter(Boolean).join(" · ")}</dd>
              </div>
            ) : null}
            {shipment.notes ? <p className="whitespace-pre-wrap rounded-md bg-secondary/60 p-2 text-xs">{shipment.notes}</p> : null}
          </dl>
        </div>

        <section aria-label={`Linha do tempo do envio ${number}`} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Linha do tempo</h3>
            {canAddEvent ? <ShipmentEventForm orderId={order.id} shipmentId={shipment.id} /> : null}
          </div>
          <ShipmentTimeline events={events} carriers={carriers} />
        </section>

        {canEdit && !final ? (
          <details className="group rounded-lg border border-border">
            <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium hover:bg-secondary/50">Editar envio / atualizar status</summary>
            <div className="border-t border-border p-3">
              <ShipmentEditForm key={`${shipment.id}-${shipment.updatedAt}`} orderId={order.id} shipment={shipment} carriers={carriers} />
            </div>
          </details>
        ) : final ? (
          <p className="text-xs text-muted-foreground">Envios entregues ou cancelados não podem mais ser alterados.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
