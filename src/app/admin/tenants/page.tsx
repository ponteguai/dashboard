import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { FilterSubmitButton } from "@/components/layout/filter-submit-button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { admin } from "@/lib/api/admin";
import type { AdminTenantRow } from "@/lib/api/types";
import { pickFilter, planKeyFilter, searchText, tenantStatusMeta, TENANT_STATUS_FILTERS } from "@/lib/domain/admin";
import { buildPageInfo, pageRequest, type SearchParams } from "@/lib/domain/pagination";
import { grantUntilText, planSourceMeta } from "@/lib/domain/plan-grants";
import { statusMeta } from "@/lib/domain/status";
import { formatDate, formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Empresas" };

export default async function AdminTenantsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = searchText(params.q);
  const status = pickFilter(params.status, TENANT_STATUS_FILTERS);
  const plan = planKeyFilter(params.plan);
  const request = pageRequest(params.page, params.pageSize);

  const { rows, info } = buildPageInfo(request, await admin.tenants({ q, status, plan, limit: request.fetchLimit, offset: request.offset }));
  const filtered = Boolean(q || status || plan);

  const columns: Column<AdminTenantRow>[] = [
    {
      key: "name",
      header: "Empresa",
      cell: (tenant) => (
        <div className="min-w-0">
          <Link href={`/admin/tenants/${tenant.id}`} className="block truncate font-medium text-primary hover:underline">
            {tenant.name}
          </Link>
          <span className="text-xs text-muted-foreground">Criada em {formatDate(tenant.createdAt)}</span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Situação",
      cell: (tenant) => {
        const meta = tenantStatusMeta(tenant.status);
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: "plan",
      header: "Plano",
      cell: (tenant) => {
        const source = tenant.planSource ? planSourceMeta(tenant.planSource) : null;
        return (
          <span className="flex flex-wrap items-center gap-1.5">
            {tenant.planName}
            {source ? <Badge tone={source.tone}>{source.label}</Badge> : null}
            {tenant.planSource === "grant" ? <span className="text-xs text-muted-foreground">{grantUntilText(tenant.grantExpiresAt)}</span> : null}
          </span>
        );
      },
    },
    {
      key: "subscription",
      header: "Assinatura",
      hideOnMobile: true,
      cell: (tenant) => statusMeta("subscription", tenant.subscriptionStatus).label,
    },
    { key: "stores", header: "Lojas", align: "right", hideOnMobile: true, cell: (tenant) => tenant.stores },
    { key: "members", header: "Membros", align: "right", hideOnMobile: true, cell: (tenant) => tenant.members },
    { key: "activity", header: "Última atividade", hideOnMobile: true, cell: (tenant) => (tenant.lastActivityAt ? <span className="whitespace-nowrap">{formatDateTime(tenant.lastActivityAt)}</span> : <span className="text-muted-foreground">—</span>) },
  ];

  return (
    <>
      <PageHeader title="Empresas" description="Todas as empresas da plataforma. Abrir uma empresa é registrado na auditoria dela." />
      <Card>
        <form method="get" action="/admin/tenants" role="search" aria-label="Filtrar empresas" className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-[1fr_11rem_11rem_auto]">
          <div>
            <label htmlFor="q" className="sr-only">
              Buscar empresa
            </label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Nome da empresa" maxLength={100} />
          </div>
          <div>
            <label htmlFor="status" className="sr-only">
              Situação
            </label>
            <Select id="status" name="status" defaultValue={status ?? ""}>
              <option value="">Todas as situações</option>
              {TENANT_STATUS_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="plan" className="sr-only">
              Plano (chave)
            </label>
            <Input id="plan" name="plan" defaultValue={plan} placeholder="Plano (chave)" maxLength={40} />
          </div>
          <div className="flex gap-2">
            <FilterSubmitButton variant="secondary">
              <Search aria-hidden="true" />
              Filtrar
            </FilterSubmitButton>
            {filtered ? (
              <Link href="/admin/tenants" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            ) : null}
          </div>
        </form>
        <DataTable
          caption="Empresas"
          columns={columns}
          rows={rows}
          rowKey={(tenant) => tenant.id}
          empty={<EmptyState icon={<Building2 aria-hidden="true" />} title={filtered ? "Nenhuma empresa encontrada" : "Nenhuma empresa"} description={filtered ? "Ajuste a busca ou os filtros." : undefined} />}
        />
        <Pagination basePath="/admin/tenants" searchParams={params} info={info} />
      </Card>
    </>
  );
}
