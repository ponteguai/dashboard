import type { Metadata } from "next";
import Link from "next/link";
import { Globe } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { admin } from "@/lib/api/admin";
import type { AdminDomain } from "@/lib/api/types";
import { DOMAIN_STATUS_FILTERS, pickFilter } from "@/lib/domain/admin";
import { buildPageInfo, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Domínios" };

export default async function AdminDomainsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  // Without a filter the API lists the pending and failed ones
  const status = pickFilter(params.status, DOMAIN_STATUS_FILTERS);
  const request = pageRequest(params.page, params.pageSize);
  const { rows, info } = buildPageInfo(request, await admin.domains({ status, limit: request.fetchLimit, offset: request.offset }));

  const tabs: TabItem[] = [
    { key: "attention", label: "Pendentes e com falha", href: "/admin/domains" },
    ...DOMAIN_STATUS_FILTERS.map((option) => ({ key: option.value, label: option.label, href: `/admin/domains?status=${option.value}` })),
  ];

  const columns: Column<AdminDomain>[] = [
    { key: "host", header: "Domínio", cell: (domain) => <span className="break-all font-medium">{domain.hostname}</span> },
    { key: "status", header: "Situação", cell: (domain) => <StatusBadge kind="domain" status={domain.status} /> },
    {
      key: "tenant",
      header: "Empresa",
      cell: (domain) => (
        <Link href={`/admin/tenants/${domain.tenantId}`} className="text-primary hover:underline">
          {domain.tenantId.slice(0, 8)}
        </Link>
      ),
    },
    { key: "error", header: "Último erro", hideOnMobile: true, className: "max-w-80", cell: (domain) => <span className="line-clamp-2 break-words text-xs text-muted-foreground">{domain.lastError ?? "—"}</span> },
    { key: "updated", header: "Atualizado", hideOnMobile: true, cell: (domain) => <span className="whitespace-nowrap">{formatDateTime(domain.updatedAt)}</span> },
  ];

  return (
    <>
      <PageHeader title="Domínios" description="Domínios próprios das lojas. A verificação e a remoção são feitas pela própria empresa; aqui você acompanha os que travaram." />
      <TabNav label="Situação dos domínios" items={tabs} active={status ?? "attention"} />
      <Card>
        <DataTable
          caption="Domínios"
          columns={columns}
          rows={rows}
          rowKey={(domain) => domain.id}
          empty={<EmptyState icon={<Globe aria-hidden="true" />} title="Nenhum domínio nesta situação" />}
        />
        <Pagination basePath="/admin/domains" searchParams={params} info={info} />
      </Card>
    </>
  );
}
