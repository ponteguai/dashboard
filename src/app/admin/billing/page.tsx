import type { Metadata } from "next";
import Link from "next/link";
import { Receipt } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { admin } from "@/lib/api/admin";
import type { AdminFeePeriod } from "@/lib/api/types";
import { FEE_PERIOD_STATUS_FILTERS, pickFilter } from "@/lib/domain/admin";
import { FEE_KIND } from "@/lib/domain/billing";
import { buildPageInfo, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { formatDate } from "@/lib/format/date";
import { formatBRL } from "@/lib/format/money";

export const metadata: Metadata = { title: "Taxas de cobrança" };

export default async function AdminFeePeriodsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const status = pickFilter(params.status, FEE_PERIOD_STATUS_FILTERS);
  const request = pageRequest(params.page, params.pageSize);
  const { rows, info } = buildPageInfo(request, await admin.feePeriods({ status, limit: request.fetchLimit, offset: request.offset }));

  const tabs: TabItem[] = [{ key: "all", label: "Todas", href: "/admin/billing" }, ...FEE_PERIOD_STATUS_FILTERS.map((option) => ({ key: option.value, label: option.value === "overdue" ? "Em atraso" : option.label, href: `/admin/billing?status=${option.value}` }))];

  const columns: Column<AdminFeePeriod>[] = [
    {
      key: "period",
      header: "Período",
      cell: (fee) => (
        <span className="whitespace-nowrap">
          {formatDate(fee.periodStart)} a {formatDate(fee.periodEnd)}
        </span>
      ),
    },
    {
      key: "tenant",
      header: "Empresa",
      cell: (fee) => (
        <Link href={`/admin/tenants/${fee.tenantId}`} className="text-primary hover:underline">
          {fee.tenantId.slice(0, 8)}
        </Link>
      ),
    },
    { key: "kind", header: "Tipo", hideOnMobile: true, cell: (fee) => FEE_KIND[fee.kind] },
    { key: "revenue", header: "Faturamento", align: "right", cell: (fee) => formatBRL(fee.revenueCents) },
    { key: "fee", header: "Taxa", align: "right", cell: (fee) => <span className="font-medium">{formatBRL(fee.feeCents)}</span> },
    { key: "status", header: "Status", cell: (fee) => <StatusBadge kind="fee" status={fee.status} /> },
  ];

  return (
    <>
      <PageHeader title="Taxas de cobrança" description="Taxa sobre o faturamento cobrada na fatura de renovação de cada empresa." />
      <Alert tone="info" className="mb-4">
        “Em atraso” são as taxas ainda <strong>faturadas</strong> mais de 14 dias depois do fim do período (não existe status “falhou”). Falhas de webhook do Stripe não são listadas: a plataforma só registra os eventos que processou.
      </Alert>
      <TabNav label="Situação das taxas" items={tabs} active={status ?? "all"} />
      <Card>
        <DataTable
          caption="Períodos de taxa"
          columns={columns}
          rows={rows}
          rowKey={(fee) => fee.id}
          empty={<EmptyState icon={<Receipt aria-hidden="true" />} title="Nenhuma taxa nesta situação" />}
        />
        <Pagination basePath="/admin/billing" searchParams={params} info={info} />
      </Card>
    </>
  );
}
