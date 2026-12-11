import type { Metadata } from "next";
import Link from "next/link";
import { History, Search } from "lucide-react";
import { AuditList } from "@/components/audit/audit-list";
import { ExportCsvButton } from "@/components/audit/export-csv-button";
import { NoPermission } from "@/components/layout/no-permission";
import { buttonVariants } from "@/components/ui/button";
import { FilterSubmitButton } from "@/components/layout/filter-submit-button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterForm } from "@/components/forms/filter-form";
import { Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { audit } from "@/lib/api/audit";
import { stores } from "@/lib/api/stores";
import { getSession } from "@/lib/auth/session";
import { ACTOR_TYPE_LABELS, AUDIT_ACTION_GROUPS, AUDIT_ACTOR_TYPES, ENTITY_TYPE_LABELS, hasAuditFilters, parseAuditFilterForm, toAuditApiFilters } from "@/lib/domain/audit";
import type { FilterRule } from "@/lib/domain/filters";
import { buildHref, buildPageInfo, pageRequest, type SearchParams } from "@/lib/domain/pagination";

export const metadata: Metadata = { title: "Atividade" };

const ACTIVITY_FILTER_RULES: FilterRule[] = [
  { kind: "pattern", field: "entityId", label: "ID da entidade", pattern: "[A-Za-z0-9._:\\-]{1,80}", message: "use apenas letras, números e . _ : -" },
  { kind: "dateRange", from: "from", to: "to" },
];

export default async function ActivityPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const session = await getSession();
  if (!session.can("audit:read")) return <NoPermission message="Somente proprietários e administradores da empresa podem ver a atividade." />;
  const tenantId = session.tenant.tenantId;

  const form = parseAuditFilterForm(params);
  const filters = toAuditApiFilters(form);
  const request = pageRequest(params.page, params.pageSize);
  const [page, storeList] = await Promise.all([audit.list(tenantId, { ...filters, limit: request.fetchLimit, offset: request.offset }), stores.list(tenantId).catch(() => [])]);
  const { rows, info } = buildPageInfo(request, page);
  const filtered = hasAuditFilters(form);
  const exportQuery = buildHref("/activity/export", form as SearchParams);

  return (
    <>
      <PageHeader
        title="Atividade"
        description="Quem fez o quê e quando: alterações feitas no painel, por assistentes de IA conectados (marcadas com “IA”), por integrações (Pagar.me, Stripe, transportadoras) e pela equipe da plataforma. O registro só cresce: nada é apagado ou editado."
        actions={<ExportCsvButton href={exportQuery} />}
      />

      <Card>
        <FilterForm rules={ACTIVITY_FILTER_RULES} action="/activity" role="search" aria-label="Filtrar atividade" className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-4">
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
              Usuário (ID)
            </label>
            <Input id="actor" name="actor" defaultValue={form.actor} maxLength={80} placeholder="ID do membro" />
          </div>
          <div>
            <label htmlFor="storeId" className="mb-1 block text-xs font-medium text-muted-foreground">
              Loja
            </label>
            <Select id="storeId" name="storeId" defaultValue={form.storeId ?? ""}>
              <option value="">Todas as lojas</option>
              {storeList.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="entityType" className="mb-1 block text-xs font-medium text-muted-foreground">
              Tipo de item
            </label>
            <Select id="entityType" name="entityType" defaultValue={form.entityType ?? ""}>
              <option value="">Todos</option>
              {Object.entries(ENTITY_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="entityId" className="mb-1 block text-xs font-medium text-muted-foreground">
              ID do item
            </label>
            <Input id="entityId" name="entityId" defaultValue={form.entityId} maxLength={80} placeholder="ID completo" />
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
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
            <FilterSubmitButton variant="secondary">
              <Search aria-hidden="true" />
              Filtrar
            </FilterSubmitButton>
            {filtered ? (
              <Link href="/activity" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            ) : null}
            <p className="ml-auto hidden text-xs text-muted-foreground sm:block">Datas em horário de Brasília. A exportação usa os mesmos filtros.</p>
          </div>
        </FilterForm>

        {rows.length === 0 ? (
          <EmptyState
            icon={<History aria-hidden="true" />}
            title={filtered ? "Nenhuma atividade encontrada" : "Nenhuma atividade registrada"}
            description={filtered ? "Ajuste os filtros ou o período." : "As alterações feitas no painel passam a aparecer aqui."}
          />
        ) : (
          <AuditList logs={rows} />
        )}
        <Pagination basePath="/activity" searchParams={params} info={info} />
      </Card>
    </>
  );
}
