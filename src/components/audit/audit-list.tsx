import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { AuditLog } from "@/lib/api/types";
import { actionLabel, actorDisplay, actorTypeLabel, actorTypeTone, changeSummary, entityHref, entityTypeLabel } from "@/lib/domain/audit";
import { formatDateTime } from "@/lib/format/date";

interface AuditListProps {
  logs: AuditLog[];
  /** Shown after the actor in cross-tenant views (admin). */
  tenantLabel?: (log: AuditLog) => React.ReactNode;
  /** The admin back-office has no tenant screens to link to. */
  linkEntities?: boolean;
}

/** One entry per row: when, who, what (humanized), on which entity (linked when routable) and an expandable "changes" view. */
export function AuditList({ logs, tenantLabel, linkEntities = true }: AuditListProps) {
  return (
    <ul className="divide-y divide-border" aria-label="Atividade">
      {logs.map((log) => {
        const { rows, redacted, showBefore, showAfter } = changeSummary(log.changes, log.entityType);
        const hasChanges = rows.length > 0 || redacted.length > 0;
        const href = linkEntities ? entityHref(log) : null;
        return (
          <li key={log.id} className="space-y-1.5 px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <time dateTime={log.occurredAt} className="text-xs font-medium tabular-nums text-muted-foreground">
                {formatDateTime(log.occurredAt)}
              </time>
              <Badge tone={actorTypeTone(log.actorType)}>
                {log.actorType === "mcp" ? <Sparkles aria-hidden="true" className="size-3" /> : null}
                {actorTypeLabel(log.actorType)}
                {log.actorType === "mcp" ? <span className="sr-only"> (feito por um cliente de IA)</span> : null}
              </Badge>
              <span className="text-sm text-muted-foreground">{actorDisplay(log)}</span>
              {tenantLabel ? <span className="text-xs">{tenantLabel(log)}</span> : null}
            </div>
            <p className="text-sm">
              <span className="font-medium">{actionLabel(log.action)}</span>
              {log.summary ? <span className="text-muted-foreground"> · {log.summary}</span> : null}
            </p>
            <p className="text-xs text-muted-foreground">
              {entityTypeLabel(log.entityType)}
              {href ? (
                <>
                  {" · "}
                  <Link href={href} className="font-medium text-primary hover:underline">
                    Abrir
                  </Link>
                </>
              ) : null}
              {log.entityId ? <code className="ml-2 rounded bg-secondary px-1 py-0.5 text-[0.6875rem]">{log.entityId.slice(0, 8)}</code> : null}
            </p>
            <details className="rounded-md border border-border text-sm">
              <summary className="cursor-pointer select-none px-3 py-1.5 text-xs font-medium hover:bg-secondary/50">Ver detalhes{hasChanges ? " e alterações" : ""}</summary>
              <div className="space-y-3 border-t border-border p-3">
                {rows.length > 0 ? (
                  <table className="w-full text-left text-xs">
                    <caption className="sr-only">Alterações registradas</caption>
                    <thead>
                      <tr className="text-muted-foreground">
                        <th scope="col" className="py-1 pr-3 font-medium">
                          Campo
                        </th>
                        {showBefore ? (
                          <th scope="col" className="py-1 pr-3 font-medium">
                            Antes
                          </th>
                        ) : null}
                        {showAfter ? (
                          <th scope="col" className="py-1 font-medium">
                            Depois
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.key} className="border-t border-border/60 align-top">
                          <th scope="row" className="py-1 pr-3 font-medium">
                            {row.label}
                          </th>
                          {showBefore ? <td className="break-words py-1 pr-3 text-muted-foreground">{row.hasBefore ? row.before : "—"}</td> : null}
                          {showAfter ? (
                            <td className="break-words py-1">
                              {row.hasAfter ? row.after : "—"}
                              {row.truncated ? <span className="ml-1.5 rounded bg-secondary px-1 py-0.5 text-[0.6875rem] text-muted-foreground">valor truncado</span> : null}
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : null}
                {redacted.length > 0 ? <p className="text-xs text-muted-foreground">Campos alterados (valores não registrados): {redacted.join(", ")}</p> : null}
                {!hasChanges ? <p className="text-xs text-muted-foreground">Esta ação não registrou campos alterados.</p> : null}
                <dl className="grid gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-[auto_1fr]">
                  {log.requestId ? (
                    <>
                      <dt className="font-medium">Requisição</dt>
                      <dd className="break-all font-mono">{log.requestId}</dd>
                    </>
                  ) : null}
                  {log.ip ? (
                    <>
                      <dt className="font-medium">IP</dt>
                      <dd className="font-mono">{log.ip}</dd>
                    </>
                  ) : null}
                  {log.userAgent ? (
                    <>
                      <dt className="font-medium">Navegador</dt>
                      <dd className="break-words">{log.userAgent}</dd>
                    </>
                  ) : null}
                  <dt className="font-medium">Ação (técnico)</dt>
                  <dd className="font-mono">{log.action}</dd>
                </dl>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
