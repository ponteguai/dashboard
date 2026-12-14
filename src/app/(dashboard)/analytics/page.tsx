import type { Metadata } from "next";
import Link from "next/link";
import { ChartColumn } from "lucide-react";
import { AgentFunnelView } from "@/components/analytics/agent-funnel";
import { FilterForm } from "@/components/forms/filter-form";
import { FilterSubmitButton } from "@/components/layout/filter-submit-button";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { analytics } from "@/lib/api/analytics";
import { stores } from "@/lib/api/stores";
import { getSession } from "@/lib/auth/session";
import { hasFunnelData, parseAnalyticsParams, periodLabel, PERIOD_LABELS, PERIOD_PRESETS, todayInSaoPaulo } from "@/lib/domain/analytics";
import type { FilterRule } from "@/lib/domain/filters";
import { buildHref, type SearchParams } from "@/lib/domain/pagination";

export const metadata: Metadata = { title: "Análises" };

const ANALYTICS_FILTER_RULES: FilterRule[] = [{ kind: "dateRange", from: "from", to: "to" }];

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  const query = parseAnalyticsParams(params, todayInSaoPaulo());
  const [funnel, storeList] = await Promise.all([
    analytics.agentFunnel(tenantId, { from: query.from, to: query.to, ...(query.storeId ? { storeId: query.storeId } : {}) }),
    stores.list(tenantId).catch(() => []),
  ]);
  const storeName = storeList.find((store) => store.id === query.storeId)?.name;

  return (
    <>
      <PageHeader
        title="Análises"
        description="Do primeiro contato no WhatsApp ao pedido pago, agente por agente. O funil acompanha as conversas iniciadas no período, em horário de Brasília."
      />

      <Card className="mb-6">
        <div className="space-y-4 p-4">
          <nav aria-label="Período" className="flex flex-wrap items-center gap-2">
            {PERIOD_PRESETS.map((days) => (
              <Link
                key={days}
                href={buildHref("/analytics", { storeId: query.storeId }, { days })}
                aria-current={query.days === days ? "page" : undefined}
                className={buttonVariants({ variant: query.days === days ? "secondary" : "outline", size: "sm" })}
              >
                {PERIOD_LABELS[days]}
              </Link>
            ))}
          </nav>
          <FilterForm rules={ANALYTICS_FILTER_RULES} action="/analytics" role="search" aria-label="Período personalizado" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="from" className="mb-1 block text-xs font-medium text-muted-foreground">
                De
              </label>
              <Input id="from" name="from" type="date" defaultValue={query.days === null ? query.from : ""} />
            </div>
            <div>
              <label htmlFor="to" className="mb-1 block text-xs font-medium text-muted-foreground">
                Até
              </label>
              <Input id="to" name="to" type="date" defaultValue={query.days === null ? query.to : ""} />
            </div>
            <div>
              <label htmlFor="storeId" className="mb-1 block text-xs font-medium text-muted-foreground">
                Loja
              </label>
              <Select id="storeId" name="storeId" defaultValue={query.storeId ?? ""}>
                <option value="">Todas as lojas</option>
                {storeList.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-end gap-2">
              <FilterSubmitButton variant="secondary">Aplicar período</FilterSubmitButton>
              {query.days === null || query.storeId ? (
                <Link href="/analytics" className={buttonVariants({ variant: "ghost" })}>
                  Limpar
                </Link>
              ) : null}
            </div>
          </FilterForm>
        </div>
      </Card>

      {query.error ? (
        <Alert tone="warning" title="Período não aplicado" className="mb-4">
          {query.error} Mostrando os últimos 30 dias.
        </Alert>
      ) : null}

      <p className="mb-4 text-sm text-muted-foreground">
        Conversas iniciadas de <strong className="font-medium text-foreground">{periodLabel(funnel.from, funnel.to)}</strong>
        {storeName ? <> na loja <strong className="font-medium text-foreground">{storeName}</strong></> : null}.
      </p>

      <Alert tone="info" title="Como os pedidos são atribuídos" className="mb-6">
        Só entram pedidos criados na conversa pelo agente ou por cotação aprovada (pedidos avulsos aprovados pela equipe); pedidos de teste e pedidos cancelados ficam de fora. Pedidos feitos
        direto na loja virtual não são atribuídos a nenhum agente. Pagamentos e pedidos que acontecem depois do período também contam para a conversa de origem.
      </Alert>

      {hasFunnelData(funnel) ? (
        <AgentFunnelView funnel={funnel} />
      ) : (
        <Card>
          <EmptyState
            icon={<ChartColumn aria-hidden="true" />}
            title="Nenhuma conversa no período"
            description="Quando clientes conversarem com os agentes de WhatsApp, o caminho da conversa até o pedido pago aparece aqui."
          />
        </Card>
      )}
    </>
  );
}
