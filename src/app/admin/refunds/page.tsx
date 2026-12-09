import type { Metadata } from "next";
import Link from "next/link";
import { Undo2 } from "lucide-react";
import { ResolveRefundDialog } from "@/components/admin/resolve-refund-dialog";
import { Alert } from "@/components/ui/alert";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { admin } from "@/lib/api/admin";
import type { AdminRefund } from "@/lib/api/types";
import { ageLabel, minutesUntilResolvable, pickFilter, REFUND_STATUS_FILTERS, REFUND_STUCK_AFTER_MINUTES } from "@/lib/domain/admin";
import { buildPageInfo, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { REFUND_SOURCE_LABELS, refundReasonLabel } from "@/lib/domain/refunds";
import { formatDateTime, orderReference } from "@/lib/format/date";
import { formatBRL } from "@/lib/format/money";

export const metadata: Metadata = { title: "Reembolsos pendentes" };

export default async function AdminRefundsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  // The API lists the refunds the gateway never confirmed by default (oldest first)
  const status = pickFilter(params.status, REFUND_STATUS_FILTERS) ?? "pending";
  const request = pageRequest(params.page, params.pageSize);
  const { rows, info } = buildPageInfo(request, await admin.refunds({ status, limit: request.fetchLimit, offset: request.offset }));
  const now = new Date();

  const tabs: TabItem[] = REFUND_STATUS_FILTERS.map((option) => ({ key: option.value, label: option.label, href: `/admin/refunds?status=${option.value}` }));

  const columns: Column<AdminRefund>[] = [
    {
      key: "refund",
      header: "Reembolso",
      cell: (refund) => (
        <div>
          <span className="font-medium tabular-nums">{formatBRL(refund.amountCents)}</span>
          <p className="text-xs text-muted-foreground">
            Pedido <code>{orderReference(refund.orderId)}</code> · {refundReasonLabel(refund.reason)}
          </p>
        </div>
      ),
    },
    {
      key: "tenant",
      header: "Empresa",
      cell: (refund) => (
        <Link href={`/admin/tenants/${refund.tenantId}`} className="text-primary hover:underline">
          {refund.tenantId.slice(0, 8)}
        </Link>
      ),
    },
    {
      key: "status",
      header: "Situação",
      cell: (refund) => (
        <span className="flex flex-wrap items-center gap-1">
          <StatusBadge kind="refund" status={refund.status} />
          <Badge tone="neutral">{REFUND_SOURCE_LABELS[refund.source]}</Badge>
        </span>
      ),
    },
    {
      key: "age",
      header: "Pedido de reembolso",
      hideOnMobile: true,
      cell: (refund) => (
        <span className="whitespace-nowrap" title={formatDateTime(refund.createdAt)}>
          {refund.status === "pending" ? ageLabel(refund.createdAt, now) : formatDateTime(refund.updatedAt)}
        </span>
      ),
    },
    { key: "failure", header: "Falha", hideOnMobile: true, cell: (refund) => <span className="text-xs text-muted-foreground">{refund.failureCode ?? "—"}</span> },
    {
      key: "action",
      header: <span className="sr-only">Ação</span>,
      align: "right",
      cell: (refund) =>
        refund.resolvable ? (
          <ResolveRefundDialog refundId={refund.id} orderReference={orderReference(refund.orderId)} amountCents={refund.amountCents} />
        ) : refund.status === "pending" ? (
          <span className="text-xs text-muted-foreground">Resolvível em {minutesUntilResolvable(refund.createdAt, now)} min</span>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="Reembolsos pendentes"
        description={`Reembolsos pedidos pelo gateway que o Pagar.me nunca confirmou. Só depois de ${REFUND_STUCK_AFTER_MINUTES} minutos eles podem ser resolvidos por aqui.`}
      />
      <Alert tone="warning" title="A API não consulta o Pagar.me" className="mb-6">
        Resolver um reembolso grava o resultado que você informar. Verifique o painel da Pagar.me antes de confirmar. Um reembolso finalizado nunca é alterado.
      </Alert>
      <TabNav label="Situação dos reembolsos" items={tabs} active={status} />
      <Card>
        <DataTable
          caption="Reembolsos de todas as empresas"
          columns={columns}
          rows={rows}
          rowKey={(refund) => refund.id}
          empty={<EmptyState icon={<Undo2 aria-hidden="true" />} title="Nenhum reembolso nesta situação" description="Nada pendente de confirmação." />}
        />
        <Pagination basePath="/admin/refunds" searchParams={params} info={info} />
      </Card>
    </>
  );
}
