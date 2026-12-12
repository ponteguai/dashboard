import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuditList } from "@/components/audit/audit-list";
import { GmvChart } from "@/components/admin/gmv-chart";
import { PlanGrantCard } from "@/components/admin/plan-grant-card";
import { TenantDeletion } from "@/components/admin/tenant-deletion";
import { TenantSuspension } from "@/components/admin/tenant-suspension";
import { Alert } from "@/components/ui/alert";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UsageMeter } from "@/components/billing/usage-meter";
import { admin } from "@/lib/api/admin";
import { isApiError } from "@/lib/api/errors";
import { aiJobStatusLabel, gmvBars, tenantStatusMeta } from "@/lib/domain/admin";
import { PLAN_RESOURCES } from "@/lib/domain/billing";
import { grantablePlans, grantUntilText, planSourceMeta, todayInBrazil } from "@/lib/domain/plan-grants";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { statusMeta } from "@/lib/domain/status";
import { PAYMENTS_MODE_META, testOrdersLabel } from "@/lib/domain/test-mode";
import { formatDate, formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Empresa" };

export default async function AdminTenantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Reading a tenant is audited by the API (admin.tenant.viewed, in the tenant's own trail)
  const [detail, deletion] = await Promise.all([
    admin.tenant(id).catch((error: unknown) => {
      if (isApiError(error) && (error.status === 404 || error.status === 400)) notFound();
      throw error;
    }),
    admin.tenantDeletion(id).catch(() => null),
  ]);
  const { tenant, subscription, plan, usage } = detail;
  const [grants, plans] = await Promise.all([
    // An API before plan grants answers 404 here: the card says it could not load
    admin.planGrants(id).catch((error: unknown) => (isApiError(error) && error.status === 404 ? null : Promise.reject(error))),
    admin.plans().then((page) => grantablePlans(page.items)),
  ]);
  const source = planSourceMeta(plan.source);
  const suspended = tenant.status === "suspended";
  const status = tenantStatusMeta(tenant.status);
  const bars = gmvBars(detail.gmvByMonth);
  const aiJobs = Object.entries(detail.aiJobs);

  return (
    <>
      <PageHeader
        title={tenant.name}
        back={{ href: "/admin/tenants", label: "Empresas" }}
        meta={<Badge tone={status.tone}>{status.label}</Badge>}
        description={`Criada em ${formatDateTime(tenant.createdAt)} · Última atividade: ${detail.lastActivityAt ? formatDateTime(detail.lastActivityAt) : "nenhuma"}`}
        actions={deletion ? null : <TenantSuspension tenantId={tenant.id} tenantName={tenant.name} suspended={suspended} />}
      />

      {suspended ? (
        <Alert tone="danger" title="Empresa suspensa" className="mb-6">
          {tenant.suspendedReason ? <>Motivo: {tenant.suspendedReason}. </> : null}
          {tenant.suspendedAt ? <>Desde {formatDateTime(tenant.suspendedAt)}. </> : null}
          {tenant.suspendedBy ? <>Por {tenant.suspendedBy}.</> : null}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Plano e assinatura</CardTitle>
            {subscription ? <StatusBadge kind="subscription" status={subscription.status} /> : <Badge>Sem assinatura</Badge>}
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              {plan.name}
              <Badge tone={source.tone}>{source.label}</Badge>
            </p>
            {detail.planGrant ? (
              <p className="text-info">
                Plano concedido pela plataforma {grantUntilText(detail.planGrant.expiresAt)}
                {subscription ? ": vale no lugar da assinatura abaixo." : "."}
              </p>
            ) : null}
            {subscription ? (
              <>
                <p className="text-muted-foreground">
                  Situação: {statusMeta("subscription", subscription.status).label}
                  {subscription.currentPeriodEnd ? ` · período até ${formatDate(subscription.currentPeriodEnd)}` : ""}
                </p>
                {subscription.cancelAtPeriodEnd ? <p className="text-warning">Cancela no fim do período.</p> : null}
              </>
            ) : (
              <p className="text-muted-foreground">{detail.planGrant ? "Sem assinatura no Stripe." : "Usa o plano padrão, sem assinatura no Stripe."}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Uso versus limites</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {PLAN_RESOURCES.map((resource) => (
              <UsageMeter
                key={resource.usageKey}
                label={resource.usageKey === "members" ? "Membros e convites" : resource.label}
                used={usage[resource.usageKey].used}
                limit={usage[resource.usageKey].limit}
                hint={resource.monthly ? "Contagem do mês corrente." : undefined}
              />
            ))}
          </CardContent>
        </Card>

        <PlanGrantCard tenantId={tenant.id} tenantName={tenant.name} grants={grants} plans={plans} today={todayInBrazil()} />

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Vendas por mês (GMV)</CardTitle>
            <span className="text-xs text-muted-foreground">Pedidos reais pagos, líquido de reembolsos · {testOrdersLabel(detail.testOrders)} fora do GMV</span>
          </CardHeader>
          <CardContent>
            <GmvChart bars={bars} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Membros ({detail.members.length})</CardTitle>
          </CardHeader>
          <Table>
            <caption className="sr-only">Membros da empresa</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Pessoa</TableHead>
                <TableHead>Função</TableHead>
                <TableHead className="hidden sm:table-cell">Entrou em</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.members.map((member) => (
                <TableRow key={member.userId}>
                  <TableCell>
                    <span className="block font-medium">{member.name ?? "Sem nome"}</span>
                    <span className="break-all text-xs text-muted-foreground">{member.email ?? "sem e-mail"}</span>
                  </TableCell>
                  <TableCell>{ROLE_LABELS[member.role] ?? member.role}</TableCell>
                  <TableCell className="hidden sm:table-cell">{formatDate(member.joinedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lojas e domínios ({detail.stores.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {detail.stores.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma loja.</p>
            ) : (
              <ul className="space-y-3">
                {detail.stores.map((store) => (
                  <li key={store.id} className="space-y-1 rounded-lg border border-border p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{store.name}</span>
                      <span className="flex flex-wrap items-center justify-end gap-1">
                        <Badge tone={PAYMENTS_MODE_META[store.paymentsMode].tone}>{PAYMENTS_MODE_META[store.paymentsMode].label}</Badge>
                        <StatusBadge kind="store" status={store.status} />
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      /{store.slug} · criada em {formatDate(store.createdAt)} · {testOrdersLabel(store.testOrders)}
                    </p>
                    {store.domains.length > 0 ? (
                      <ul className="flex flex-wrap gap-2 pt-1">
                        {store.domains.map((domain) => (
                          <li key={domain.hostname} className="flex items-center gap-1.5 text-xs">
                            <code>{domain.hostname}</code>
                            <StatusBadge kind="domain" status={domain.status} />
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Tarefas de IA</CardTitle>
            <Link href="/admin/ai-jobs" className="text-sm font-medium text-primary hover:underline">
              Ver tarefas com problema
            </Link>
          </CardHeader>
          <CardContent>
            {aiJobs.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma tarefa de IA registrada.</p>
            ) : (
              <ul className="flex flex-wrap gap-3 text-sm">
                {aiJobs.map(([jobStatus, count]) => (
                  <li key={jobStatus} className="rounded-lg border border-border px-3 py-2">
                    <span className="text-muted-foreground">{aiJobStatusLabel(jobStatus)}: </span>
                    <strong className="tabular-nums">{count}</strong>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Reembolsos</CardTitle>
            <Link href="/admin/refunds" className="text-sm font-medium text-primary hover:underline">
              Ver reembolsos pendentes (todas as empresas)
            </Link>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Um reembolso pelo gateway que o Pagar.me nunca confirma fica “pendente”. Depois de 15 minutos a fila de reembolsos pendentes permite resolvê-lo, depois de conferir o painel da Pagar.me.
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Atividade recente</CardTitle>
            <Link href={`/admin/audit?tenantId=${tenant.id}`} className="text-sm font-medium text-primary hover:underline">
              Ver toda a atividade
            </Link>
          </CardHeader>
          {detail.recentAudit.length === 0 ? <CardContent className="text-sm text-muted-foreground">Nenhuma atividade registrada.</CardContent> : <AuditList logs={detail.recentAudit} linkEntities={false} />}
        </Card>

        <TenantDeletion tenantId={tenant.id} tenantName={tenant.name} suspended={suspended} initial={deletion} />
      </div>
    </>
  );
}
