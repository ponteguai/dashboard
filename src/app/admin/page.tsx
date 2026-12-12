import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { admin } from "@/lib/api/admin";
import type { AdminHealth } from "@/lib/api/types";
import { getAdminOverview } from "@/lib/auth/admin";
import { healthReasonText, healthStatusMeta } from "@/lib/domain/admin-health";
import { formatDateTime } from "@/lib/format/date";
import { formatBRL } from "@/lib/format/money";
import { testOrdersLabel } from "@/lib/domain/test-mode";

export const metadata: Metadata = { title: "Visão geral" };

function HealthBanner({ health }: { health: AdminHealth }) {
  const status = healthStatusMeta(health.status);
  return (
    <Alert tone={health.status === "down" ? "danger" : "warning"} title={status.title} className="mb-6">
      <ul className="list-disc space-y-1 pl-4">
        {health.reasons.slice(0, 3).map((reason, index) => (
          <li key={`${reason.code}-${reason.integration ?? index}`}>{healthReasonText(reason)}</li>
        ))}
      </ul>
      <Link href="/admin/health" className="mt-1 inline-block font-medium underline">
        Ver saúde da plataforma
      </Link>
    </Alert>
  );
}

export default async function AdminOverviewPage() {
  // The health call never fails the overview: an older API (404) or a hiccup simply hides the banner
  const [overview, health] = await Promise.all([getAdminOverview(), admin.health().catch(() => null)]);
  const attention = overview.aiJobs.dead + overview.aiJobs.failed + overview.domains.pending + overview.domains.failed + overview.feePeriodsOverdue;
/** Channels needing attention (from `X-Total-Count`); null when the API cannot tell (an older API without the route). */
async function channelsNeedingAttention(): Promise<number | null> {
  try {
    const page = await admin.channels({ attention: true, limit: 1 });
    return page.total ?? page.items.length;
  } catch {
    return null;
  }
}

export default async function AdminOverviewPage() {
  const [overview, channelsAttention] = await Promise.all([getAdminOverview(), channelsNeedingAttention()]);
  const attention = overview.aiJobs.dead + overview.aiJobs.failed + overview.domains.pending + overview.domains.failed + overview.feePeriodsOverdue + (channelsAttention ?? 0);

  return (
    <>
      <PageHeader title="Visão geral" description={`Dados de ${formatDateTime(overview.generatedAt)}. GMV já desconta reembolsos; MRR é uma estimativa (assinaturas ativas).`} />

      {health && health.status !== "ok" ? <HealthBanner health={health} /> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Empresas" value={overview.tenants.total} hint={`${overview.tenants.byStatus.active} ativas · ${overview.tenants.byStatus.suspended} suspensas`} href="/admin/tenants" />
        <StatCard label="MRR (estimado)" value={formatBRL(overview.mrrCents)} hint="Assinaturas ativas" />
        <StatCard label="GMV (30 dias)" value={formatBRL(overview.gmv30dCents)} hint="Pedidos pagos, líquido de reembolsos" />
        <StatCard label="Taxas faturadas (30 dias)" value={formatBRL(overview.feesInvoiced30dCents)} href="/admin/billing" />
        <StatCard label="Pedidos nas últimas 24 h" value={overview.orders.last24h} hint="Só pedidos reais" />
        <StatCard label="Pedidos nos últimos 7 dias" value={overview.orders.last7d} hint={`Só pedidos reais · ${testOrdersLabel(overview.orders.testLast7d)} nos 7 dias`} />
        <StatCard label="Tarefas de IA com problema" value={overview.aiJobs.dead + overview.aiJobs.failed} hint={`${overview.aiJobs.dead} mortas · ${overview.aiJobs.failed} com falha`} href="/admin/ai-jobs" />
        <StatCard label="Domínios com problema" value={overview.domains.pending + overview.domains.failed} hint={`${overview.domains.pending} pendentes · ${overview.domains.failed} com falha`} href="/admin/domains" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Empresas por plano</CardTitle>
          </CardHeader>
          <CardContent>
            {overview.tenants.byPlan.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma empresa ainda.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {overview.tenants.byPlan.map((plan) => (
                  <li key={plan.planKey} className="flex items-center justify-between gap-3">
                    <Link href={`/admin/tenants?plan=${encodeURIComponent(plan.planKey)}`} className="text-primary hover:underline">
                      {plan.planName}
                    </Link>
                    <span className="font-medium tabular-nums">{plan.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Precisa de atenção</CardTitle>
            {attention > 0 ? <Badge tone="warning">{attention}</Badge> : <Badge tone="success">Tudo em dia</Badge>}
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              <li className="flex justify-between gap-3">
                <Link href="/admin/billing?status=overdue" className="text-primary hover:underline">
                  Taxas em atraso (faturadas há mais de 14 dias do fim do período)
                </Link>
                <span className="font-medium tabular-nums">{overview.feePeriodsOverdue}</span>
              </li>
              <li className="flex justify-between gap-3">
                <Link href="/admin/ai-jobs?status=dead" className="text-primary hover:underline">
                  Tarefas de IA mortas
                </Link>
                <span className="font-medium tabular-nums">{overview.aiJobs.dead}</span>
              </li>
              <li className="flex justify-between gap-3">
                <Link href="/admin/domains?status=failed" className="text-primary hover:underline">
                  Domínios com falha
                </Link>
                <span className="font-medium tabular-nums">{overview.domains.failed}</span>
              </li>
              {channelsAttention !== null ? (
                <li className="flex justify-between gap-3">
                  <Link href="/admin/channels?attention=1" className="text-primary hover:underline">
                    Canais de WhatsApp com atenção (desconectados, sem agente ou sem responder)
                  </Link>
                  <span className="font-medium tabular-nums">{channelsAttention}</span>
                </li>
              ) : null}
              <li className="flex justify-between gap-3">
                <Link href="/admin/tenants?status=suspended" className="text-primary hover:underline">
                  Empresas suspensas
                </Link>
                <span className="font-medium tabular-nums">{overview.tenants.byStatus.suspended}</span>
              </li>
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Falhas de webhook do Stripe não aparecem aqui: a plataforma só registra os eventos que processou.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
