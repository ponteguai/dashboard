import { Eye, EyeOff } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import type { Carrier, ShipmentEvent } from "@/lib/api/types";
import { eventSource, sortEvents } from "@/lib/domain/carriers";
import { formatDateTime } from "@/lib/format/date";

/**
 * Timeline of one shipment (newest first): what happened, where, when, who recorded it and whether the buyer sees it.
 * Carrier integration is manual today: every entry is typed by the team (the badge says so).
 */
export function ShipmentTimeline({ events, carriers = [] }: { events: ShipmentEvent[]; carriers?: Carrier[] }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">Nenhum evento registrado ainda. As mudanças de status e os eventos que você adicionar aparecem aqui.</p>;

  return (
    <ol className="space-y-3 border-l-2 border-border pl-4" aria-label="Linha do tempo do envio">
      {sortEvents(events).map((event) => {
        const source = eventSource(event.source, carriers);
        return (
          <li key={event.id} className="relative">
            <span aria-hidden="true" className="absolute -left-[1.4rem] top-1.5 size-2.5 rounded-full border-2 border-card bg-primary" />
            <div className="flex flex-wrap items-center gap-2">
              <time dateTime={event.occurredAt} className="text-xs font-medium tabular-nums text-muted-foreground">
                {formatDateTime(event.occurredAt)}
              </time>
              {event.status ? <StatusBadge kind="shipment" status={event.status} /> : null}
              <Badge tone={source.automatic ? "info" : "neutral"}>{source.label}</Badge>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                {event.visibleToBuyer ? <Eye aria-hidden="true" className="size-3.5" /> : <EyeOff aria-hidden="true" className="size-3.5" />}
                {event.visibleToBuyer ? "Visível ao comprador" : "Interno"}
              </span>
            </div>
            <p className="mt-0.5 text-sm">{event.description}</p>
            {event.location ? <p className="text-xs text-muted-foreground">{event.location}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
