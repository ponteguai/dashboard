import type { Metadata } from "next";
import { CalendarClock, Check, Gift, Percent } from "lucide-react";
import { CheckoutReturnBanner, PortalButton, SubscribeButton } from "@/components/billing/billing-actions";
import { UsageMeter } from "@/components/billing/usage-meter";
import { NoPermission } from "@/components/layout/no-permission";
import { Alert } from "@/components/ui/alert";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { billing } from "@/lib/api/billing";
import type { FeePeriod, PlanView } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";
import { canOpenPortal, canStartCheckout, FEE_KIND, feePercent, formatLimit, hasActiveSubscription, monthlyResetText, parseCheckoutReturn, PLAN_RESOURCES } from "@/lib/domain/billing";
import { firstParam, type SearchParams } from "@/lib/domain/pagination";
import { grantedPlanText } from "@/lib/domain/plan-grants";
import { isTenantSuspended } from "@/lib/domain/suspension";
import { formatDate } from "@/lib/format/date";
import { formatBRL } from "@/lib/format/money";

export const metadata: Metadata = { title: "Assinatura" };

const feeColumns: Column<FeePeriod>[] = [
  {
    key: "period",
    header: "Período",
    cell: (fee) => (
      <span className="whitespace-nowrap">
        {formatDate(fee.periodStart)} a {formatDate(fee.periodEnd)}
      </span>
    ),
  },
  { key: "kind", header: "Tipo", hideOnMobile: true, cell: (fee) => FEE_KIND[fee.kind] },
  { key: "revenue", header: "Faturamento", align: "right", cell: (fee) => formatBRL(fee.revenueCents) },
  { key: "rate", header: "Taxa", align: "right", hideOnMobile: true, cell: (fee) => feePercent(fee.feeBps) },
  { key: "fee", header: "Valor da taxa", align: "right", cell: (fee) => <span className="font-medium">{formatBRL(fee.feeCents)}</span> },
  { key: "status", header: "Status", cell: (fee) => <StatusBadge kind="fee" status={fee.status} /> },
];

function PlanCard({ plan, current, granted, overview }: { plan: PlanView; current: boolean; granted: boolean; overview: Parameters<typeof canStartCheckout>[0] }) {
  const checkout = canStartCheckout(overview);
  return (
    <Card className={current ? "border-primary ring-1 ring-primary" : undefined}>
      <CardHeader className="sm:flex-col sm:items-start">
        <div className="flex w-full items-center justify-between gap-2">
          <CardTitle>{plan.name}</CardTitle>
          {current ? <Badge tone={granted ? "info" : "success"}>{granted ? "Plano concedido" : "Plano atual"}</Badge> : null}
        </div>
        <p className="text-2xl font-semibold tabular-nums">
          {plan.monthlyPriceCents === 0 ? "Grátis" : formatBRL(plan.monthlyPriceCents)}
          {plan.monthlyPriceCents === 0 ? null : <span className="text-sm font-normal text-muted-foreground"> /mês</span>}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-2 text-sm">
          {PLAN_RESOURCES.map((resource) => (
            <li key={resource.limitKey} className="flex items-center gap-2">
              <Check aria-hidden="true" className="size-4 text-success" />
              {resource.planLabel}: <strong>{formatLimit(plan.limits[resource.limitKey])}</strong>
            </li>
          ))}
          <li className="flex items-center gap-2">
            <Percent aria-hidden="true" className="size-4 text-muted-foreground" />
            Taxa sobre faturamento: <strong>{feePercent(plan.feeBps)}</strong>
          </li>
        </ul>
        {current ? null : plan.purchasable && checkout ? (
          <SubscribeButton planKey={plan.key} planName={plan.name} />
        ) : plan.purchasable && overview.enabled ? (
          <p className="text-xs text-muted-foreground">Para trocar de plano, use “Gerenciar assinatura” (portal de pagamento).</p>
        ) : !plan.purchasable ? (
          <p className="text-xs text-muted-foreground">Plano usado por quem não tem assinatura ativa.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default async function BillingPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await getSession();
  if (!session.can("billing:manage")) {
    return (
      <>
        <PageHeader title="Assinatura" />
        <NoPermission message="Somente proprietários e administradores veem e alteram a assinatura da empresa." />
      </>
    );
  }

  const params = await searchParams;
  const checkoutReturn = parseCheckoutReturn(params.checkout);
  const tenantId = session.tenant.tenantId;
  const overview = await billing.overview(tenantId);
  // The fee tab only exists while billing is on
  const requestedTab = firstParam(params.tab);
  const tab: "plan" | "usage" | "fees" = requestedTab === "usage" ? "usage" : overview.enabled && requestedTab === "fees" ? "fees" : "plan";
  // A suspended tenant may still open this page (GET /billing) but the fee history is closed to it: show the rest
  const fees = tab === "fees" ? await billing.fees(tenantId, 50).catch((error: unknown) => (isTenantSuspended(error) ? [] : Promise.reject(error))) : [];

  const { subscription, currentPlan, upcomingFee } = overview;
  const active = hasActiveSubscription(subscription);
  const granted = overview.planSource === "grant";
  const tabs: TabItem[] = [
    { key: "plan", label: "Plano", href: "/settings/billing" },
    { key: "usage", label: "Uso", href: "/settings/billing?tab=usage" },
    ...(overview.enabled ? [{ key: "fees", label: "Taxas", href: "/settings/billing?tab=fees" }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Assinatura"
        description="Plano, limites de uso e a taxa sobre o faturamento."
        actions={canOpenPortal(overview) ? <PortalButton /> : null}
      />

      <TabNav label="Seções da assinatura" items={tabs} active={tab} />

      <div className="space-y-6">
        {checkoutReturn ? <CheckoutReturnBanner result={checkoutReturn} /> : null}

        {!overview.enabled ? (
          <Alert tone="info" title="Cobrança não ativada nesta plataforma">
            Não há planos pagos, taxa sobre faturamento nem cobrança por assinatura. Os limites (aba “Uso”) são os do plano padrão.
          </Alert>
        ) : null}

        {tab === "plan" ? (
          <>
          <Card>
            <CardHeader>
              <CardTitle>Seu plano</CardTitle>
              {overview.enabled ? <StatusBadge kind="subscription" status={subscription?.status ?? "none"} /> : null}
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-xl font-semibold">
                {currentPlan.name}
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  {granted
                    ? "sem custo"
                    : `${currentPlan.monthlyPriceCents === 0 ? "grátis" : `${formatBRL(currentPlan.monthlyPriceCents)}/mês`} · taxa de ${feePercent(currentPlan.feeBps)} sobre o faturamento`}
                </span>
              </p>
              {granted ? (
                <p className="flex items-center gap-2 font-medium">
                  <Gift aria-hidden="true" className="size-4 text-info" />
                  {grantedPlanText(overview.grant?.expiresAt)}.
                </p>
              ) : null}
              {granted ? (
                <p className="text-muted-foreground">
                  Sem cobrança no Stripe: não há mensalidade nem taxa sobre o faturamento por este plano.
                  {active ? " Sua assinatura continua ativa e é cobrada normalmente; quando a concessão terminar, volta a valer o plano dela." : " Quando a concessão terminar, você volta ao plano padrão (ou ao plano que assinar)."}
                </p>
              ) : null}
              {subscription?.startedAt ? <p className="text-muted-foreground">Assinante desde {formatDate(subscription.startedAt)}.</p> : null}
              {subscription && active && subscription.currentPeriodEnd ? (
                <p className="flex items-center gap-2">
                  <CalendarClock aria-hidden="true" className="size-4 text-muted-foreground" />
                  {subscription.cancelAtPeriodEnd ? "Termina em" : "Próxima renovação em"} <strong>{formatDate(subscription.currentPeriodEnd)}</strong>
                </p>
              ) : null}
              {subscription?.cancelAtPeriodEnd && active ? (
                <Alert tone="warning">A assinatura foi cancelada e não será renovada. Até a data acima você mantém o plano; depois volta ao plano padrão, sem apagar nada (só novos cadastros acima do limite são bloqueados).</Alert>
              ) : null}
              {subscription?.status === "past_due" ? (
                <Alert tone="warning" title="Pagamento em atraso">
                  O Stripe está tentando cobrar novamente. Atualize o cartão pelo portal para manter o plano.
                </Alert>
              ) : null}
              {subscription && !active && subscription.status !== "none" && !granted ? (
                <Alert tone="info">Sua assinatura não está ativa. Você está no plano padrão; assine um plano abaixo para voltar.</Alert>
              ) : null}
            </CardContent>
          </Card>

        <section aria-labelledby="planos" className="space-y-3">
          <h2 id="planos" className="text-lg font-semibold">
            Planos
          </h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {overview.plans.map((plan) => (
              <PlanCard key={plan.key} plan={plan} current={plan.key === currentPlan.key} granted={granted} overview={overview} />
            ))}
          </div>
        </section>
          </>
        ) : tab === "usage" ? (
          <Card>
            <CardHeader className="sm:flex-col sm:items-start">
              <CardTitle>Uso do plano</CardTitle>
              <CardDescription>Limites do plano {currentPlan.name}. Passar do limite bloqueia novos cadastros e usos; nada é apagado.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {PLAN_RESOURCES.map((resource) => (
                <UsageMeter
                  key={resource.usageKey}
                  label={resource.label}
                  used={overview.usage[resource.usageKey]}
                  limit={currentPlan.limits[resource.limitKey]}
                  fullText={resource.fullText}
                  upgradeHref="/settings/billing#planos"
                  hint={[resource.hint, resource.monthly ? monthlyResetText(overview.monthlyPeriod.end) : undefined].filter(Boolean).join(" ") || undefined}
                />
              ))}
            </CardContent>
          </Card>
        ) : (
          <>
          <Card>
            <CardHeader className="sm:flex-col sm:items-start">
              <CardTitle>Taxa acumulada até agora</CardTitle>
              <CardDescription>
                A taxa sobre o faturamento é cobrada junto com a renovação: a fatura da renovação traz duas linhas, a mensalidade do plano e esta taxa. Não há cobrança separada.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {upcomingFee ? (
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted-foreground">Faturamento desde {formatDate(upcomingFee.periodStart)}</dt>
                    <dd className="text-lg font-semibold tabular-nums">{formatBRL(upcomingFee.revenueCents)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Taxa do plano</dt>
                    <dd className="text-lg font-semibold tabular-nums">{feePercent(upcomingFee.feeBps)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Taxa estimada</dt>
                    <dd className="text-lg font-semibold tabular-nums">{formatBRL(upcomingFee.estimatedFeeCents)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Será cobrada na renovação de</dt>
                    <dd className="text-lg font-semibold">{upcomingFee.renewsAt ? formatDate(upcomingFee.renewsAt) : "—"}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">Ainda não há faturamento a cobrar: a taxa passa a acumular depois que uma assinatura paga estiver ativa.</p>
              )}
              <p className="mt-4 text-xs text-muted-foreground">
                Faturamento = soma dos pedidos pagos no período, sem pedidos cancelados nem reembolsados (inclui pedidos marcados como pagos manualmente). O valor é uma estimativa até a fatura ser gerada.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Histórico de taxas</CardTitle>
            </CardHeader>
            <DataTable
              caption="Histórico de taxas sobre faturamento"
              columns={feeColumns}
              rows={fees}
              rowKey={(fee) => fee.id}
              empty={<EmptyState title="Nenhuma taxa cobrada ainda" description="Cada renovação da assinatura gera uma linha aqui, com o faturamento usado no cálculo." />}
            />
          </Card>
          </>
        )}
      </div>
    </>
  );
}
