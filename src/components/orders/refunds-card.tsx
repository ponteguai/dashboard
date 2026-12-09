import { Undo2 } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Refund } from "@/lib/api/types";
import { REFUND_SOURCE_HINTS, REFUND_SOURCE_LABELS, refundReasonLabel, type RefundSummary } from "@/lib/domain/refunds";
import { formatDateTime } from "@/lib/format/date";
import { formatBRL } from "@/lib/format/money";

/** Paid / refunded / net of the order, the money still being processed, and the history of refund attempts. */
export function RefundsCard({ summary, refunds }: { summary: RefundSummary; refunds: Refund[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Valores e reembolsos</CardTitle>
        {summary.refundedCents > 0 ? <Badge tone={summary.netCents === 0 ? "danger" : "warning"}>{summary.netCents === 0 ? "Reembolsado" : "Reembolsado em parte"}</Badge> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Pago</dt>
            <dd className="tabular-nums">{formatBRL(summary.paidCents)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Reembolsado</dt>
            <dd className="tabular-nums">{summary.refundedCents > 0 ? `− ${formatBRL(summary.refundedCents)}` : formatBRL(0)}</dd>
          </div>
          {summary.pendingCents > 0 ? (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Em processamento</dt>
              <dd className="tabular-nums text-warning">{formatBRL(summary.pendingCents)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-3 border-t border-border pt-1.5 font-semibold">
            <dt>Líquido</dt>
            <dd className="tabular-nums">{formatBRL(summary.netCents)}</dd>
          </div>
        </dl>

        {refunds.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Undo2 aria-hidden="true" className="size-4" />
            Nenhum reembolso neste pedido.
          </p>
        ) : (
          <ul className="space-y-2" aria-label="Histórico de reembolsos">
            {refunds.map((refund) => (
              <li key={refund.id} className="space-y-1 rounded-lg border border-border px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium tabular-nums">{formatBRL(refund.amountCents)}</span>
                  <StatusBadge kind="refund" status={refund.status} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {refundReasonLabel(refund.reason)} · {REFUND_SOURCE_LABELS[refund.source]} · {formatDateTime(refund.createdAt)}
                </p>
                {refund.note ? <p className="whitespace-pre-wrap text-xs">{refund.note}</p> : null}
                {refund.status === "failed" && (refund.failureMessage || refund.failureCode) ? <p className="text-xs text-destructive">{refund.failureMessage ?? refund.failureCode}</p> : null}
                {refund.status === "pending" ? <p className="text-xs text-warning">Aguardando a confirmação do Pagar.me. O valor fica reservado até lá.</p> : null}
                {refund.source === "external" ? <p className="text-xs text-muted-foreground">{REFUND_SOURCE_HINTS.external}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
