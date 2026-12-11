import type { Metadata } from "next";
import Link from "next/link";
import { History, Search } from "lucide-react";
import { AuditList } from "@/components/audit/audit-list";
import { buttonVariants } from "@/components/ui/button";
import { FilterSubmitButton } from "@/components/layout/filter-submit-button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterForm } from "@/components/forms/filter-form";
import { Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { admin } from "@/lib/api/admin";
import { ACTOR_TYPE_LABELS, AUDIT_ACTION_GROUPS, AUDIT_ACTOR_TYPES, hasAuditFilters, parseAuditFilterForm, toAuditApiFilters } from "@/lib/domain/audit";
import type { FilterRule } from "@/lib/domain/filters";
import { buildPageInfo, firstParam, pageRequest, type SearchParams } from "@/lib/domain/pagination";

export const metadata: Metadata = { title: "Auditoria" };

const AUDIT_FILTER_RULES: FilterRule[] = [
  { kind: "uuid", field: "tenantId", label: "Empresa" },
  { kind: "dateRange", from: "from", to: "to" },
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const form = parseAuditFilterForm(params);
  const rawTenant = firstParam(params.tenantId);
  const tenantId = rawTenant && UUID.test(rawTenant) ? rawTenant : undefined;
  const request = pageRequest(params.page, params.pageSize);

  const { rows, info } = buildPageInfo(request, await admin.auditLogs({ ...toAuditApiFilters(form), tenantId, limit: request.fetchLimit, offset: request.offset }));
  const filtered = hasAuditFilters(form) || Boolean(tenantId);

  return (
    <>
      <PageHeader title="Auditoria" description="Atividade de todas as empresas e da plataforma. O registro só cresce: nada é apagado ou editado." />
      <Card>
        <FilterForm rules={AUDIT_FILTER_RULES} action="/admin/audit" role="search" aria-label="Filtrar auditoria" className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="tenantId" className="mb-1 block text-xs font-medium text-muted-foreground">
              Empresa (ID)
            </label>
            <Input id="tenantId" name="tenantId" defaultValue={tenantId} maxLength={36} placeholder="ID da empresa" />
          </div>
          <div>
            <label htmlFor="action" className="mb-1 block text-xs font-medium text-muted-foreground">
              Tipo de ação
            </label>
            <Select id="action" name="action" defaultValue={form.action ?? ""}>
              <option value="">Todas</option>
              {AUDIT_ACTION_GROUPS.map((group) => (
                <option key={group.prefix} value={group.prefix}>
                  {group.label}
                </option>
              ))}
              <option value="admin.">Administração da plataforma</option>
            </Select>
          </div>
          <div>
            <label htmlFor="actorType" className="mb-1 block text-xs font-medium text-muted-foreground">
              Quem fez
            </label>
            <Select id="actorType" name="actorType" defaultValue={form.actorType ?? ""}>
              <option value="">Qualquer origem</option>
              {AUDIT_ACTOR_TYPES.map((type) => (
                <option key={type} value={type}>
                  {ACTOR_TYPE_LABELS[type]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="actor" className="mb-1 block text-xs font-medium text-muted-foreground">
              Ator (ID)
            </label>
            <Input id="actor" name="actor" defaultValue={form.actor} maxLength={80} />
          </div>
          <div>
            <label htmlFor="from" className="mb-1 block text-xs font-medium text-muted-foreground">
              De
            </label>
            <Input id="from" name="from" type="date" defaultValue={form.from} />
          </div>
          <div>
            <label htmlFor="to" className="mb-1 block text-xs font-medium text-muted-foreground">
              Até
            </label>
            <Input id="to" name="to" type="date" defaultValue={form.to} />
          </div>
          <div className="flex items-end gap-2 sm:col-span-2">
            <FilterSubmitButton variant="secondary">
              <Search aria-hidden="true" />
              Filtrar
            </FilterSubmitButton>
            {filtered ? (
              <Link href="/admin/audit" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            ) : null}
          </div>
        </FilterForm>
        {rows.length === 0 ? (
          <EmptyState icon={<History aria-hidden="true" />} title={filtered ? "Nenhuma atividade encontrada" : "Nenhuma atividade registrada"} description={filtered ? "Ajuste os filtros ou o período." : undefined} />
        ) : (
          <AuditList
            logs={rows}
            linkEntities={false}
            tenantLabel={(log) =>
              "tenantId" in log && log.tenantId ? (
                <Link href={`/admin/tenants/${log.tenantId}`} className="font-medium text-primary hover:underline">
                  Empresa {String(log.tenantId).slice(0, 8)}
                </Link>
              ) : (
                <span className="text-muted-foreground">Plataforma</span>
              )
            }
          />
        )}
        <Pagination basePath="/admin/audit" searchParams={params} info={info} />
      </Card>
    </>
  );
}
