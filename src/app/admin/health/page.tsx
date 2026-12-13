import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { CheckIntegrationButton } from "@/components/admin/check-integration-button";
import { admin } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/errors";
import type { AdminHealth, AdminIntegrationHealth } from "@/lib/api/types";
import {
  formatTimeAgo,
  formatUptime,
  hasLiveCheck,
  healthReasonText,
  healthStatusMeta,
  integrationDetails,
  integrationLabel,
  integrationStateMeta,
  sortIntegrations,
} from "@/lib/domain/admin-health";
import { formatDateTime } from "@/lib/format/date";

export const metadata: Metadata = { title: "Saúde da plataforma" };

async function loadHealth(): Promise<AdminHealth | null> {
  try {
    return await admin.health();
  } catch (error) {
    // An API older than the health endpoint (the dashboard supports API versions N-1 and N)
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

function When({ at, now }: { at: string | null; now: Date }) {
  return at ? <time dateTime={at} title={formatDateTime(at)}>{formatTimeAgo(at, now)}</time> : <span>—</span>;
}

function IntegrationCard({ item, now }: { item: AdminIntegrationHealth; now: Date }) {
  const state = integrationStateMeta(item.state);
  const label = integrationLabel(item.name);
  const details = integrationDetails(item.details);
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <CardTitle className="text-base">{label}</CardTitle>
        <Badge tone={state.tone}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {state.label}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Configurada</dt>
          <dd>{item.configured ? "Sim" : "Não"}</dd>
          {details.map((detail) => (
            <div key={detail.key} className="contents">
              <dt className="text-muted-foreground">{detail.label}</dt>
              <dd className="break-all">{detail.value}</dd>
            </div>
          ))}
          {item.configured ? (
            <>
              <dt className="text-muted-foreground">Último sucesso</dt>
              <dd>
                <When at={item.lastSuccessAt} now={now} />
              </dd>
              <dt className="text-muted-foreground">Último erro</dt>
              <dd>
                <When at={item.lastFailureAt} now={now} />
                {item.consecutiveFailures > 1 ? <span className="text-muted-foreground"> · {item.consecutiveFailures} falhas seguidas</span> : null}
              </dd>
            </>
          ) : null}
        </dl>
        {item.lastError ? <p className="break-words rounded-md bg-muted px-3 py-2 font-mono text-xs">{item.lastError}</p> : null}
        {item.configured && hasLiveCheck(item.name) ? (
          <div className="flex flex-wrap items-center gap-2">
            <CheckIntegrationButton integration={item.name} label={label} paid={item.name === "llm"} />
            {item.name === "llm" ? <span className="text-xs text-muted-foreground">Faz uma chamada mínima (paga) ao modelo.</span> : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default async function AdminHealthPage() {
  const health = await loadHealth();
  if (!health) {
    return (
      <>
        <PageHeader title="Saúde da plataforma" />
        <Alert tone="info" title="Indisponível nesta versão da API">
          A API em produção ainda não oferece o diagnóstico de saúde. Ele aparece aqui assim que a API for atualizada.
        </Alert>
      </>
    );
  }

  const now = new Date(health.generatedAt);
  const status = healthStatusMeta(health.status);
  const pending = health.migrations?.pending ?? [];

  return (
    <>
      <PageHeader
        title="Saúde da plataforma"
        meta={<Badge tone={status.tone}>{status.label}</Badge>}
        description={`Dados de ${formatDateTime(health.generatedAt)}. Último sucesso e último erro vêm da instância da API que respondeu e recomeçam quando ela reinicia.`}
      />

      <Alert tone={status.tone === "neutral" ? "info" : status.tone} title={status.title} className="mb-6">
        {health.reasons.length === 0 ? (
          "Nenhum problema encontrado."
        ) : (
          <ul className="list-disc space-y-1 pl-4">
            {health.reasons.map((reason, index) => (
              <li key={`${reason.code}-${reason.integration ?? index}`}>{healthReasonText(reason)}</li>
            ))}
          </ul>
        )}
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Versão da API" value={health.api.version} hint={`Node ${health.api.nodeVersion} · ${health.api.environment}`} />
        <StatCard label="No ar há" value={formatUptime(health.api.uptimeSeconds)} hint={`Desde ${formatDateTime(health.api.startedAt)}`} />
        <StatCard
          label="Migrações"
          value={health.migrations ? `${health.migrations.applied}/${health.migrations.available}` : "—"}
          hint={health.migrations ? (pending.length > 0 ? `Pendentes: ${pending.join(", ")}` : "Todas aplicadas") : "Banco indisponível"}
        />
        <StatCard
          label="Servidor MCP"
          value={!health.mcpServer.configured ? "Não verificado" : health.mcpServer.reachable ? "No ar" : "Fora do ar"}
          hint={health.mcpServer.version ? `Versão ${health.mcpServer.version}` : health.mcpServer.configured ? "Versão não informada" : undefined}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tarefas de IA (24 h)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {health.aiJobs ? (
              <>
                <ul className="space-y-2">
                  <li className="flex justify-between gap-3">
                    <Link href="/admin/ai-jobs?status=dead" className="text-primary hover:underline">
                      Mortas (esgotaram as tentativas)
                    </Link>
                    <span className="font-medium tabular-nums">{health.aiJobs.dead24h}</span>
                  </li>
                  <li className="flex justify-between gap-3">
                    <Link href="/admin/ai-jobs?status=failed" className="text-primary hover:underline">
                      Com falha
                    </Link>
                    <span className="font-medium tabular-nums">{health.aiJobs.failed24h}</span>
                  </li>
                  <li className="flex justify-between gap-3">
                    <span>Aguardando nova tentativa</span>
                    <span className="font-medium tabular-nums">{health.aiJobs.retrying}</span>
                  </li>
                  <li className="flex justify-between gap-3">
                    <span>Vencidas, ainda não processadas</span>
                    <span className="font-medium tabular-nums">{health.aiJobs.overdue}</span>
                  </li>
                </ul>
                {health.aiJobs.latestError ? (
                  <div className="space-y-1">
                    <p className="text-muted-foreground">
                      Último erro <When at={health.aiJobs.latestError.at} now={now} />
                    </p>
                    <p className="break-words rounded-md bg-muted px-3 py-2 font-mono text-xs">{health.aiJobs.latestError.message}</p>
                  </div>
                ) : (
                  <p className="text-muted-foreground">Nenhum erro nas últimas 24 h.</p>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">Sem dados: o banco não pôde ser consultado.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Outros sinais</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              <li className="flex justify-between gap-3">
                <Link href="/admin/domains?status=failed" className="text-primary hover:underline">
                  Domínios com falha
                </Link>
                <span className="font-medium tabular-nums">{health.domains?.failed ?? "—"}</span>
              </li>
              <li className="flex justify-between gap-3">
                <Link href="/admin/billing?status=overdue" className="text-primary hover:underline">
                  Taxas em atraso
                </Link>
                <span className="font-medium tabular-nums">{health.feePeriodsOverdue ?? "—"}</span>
              </li>
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">As credenciais do Pagar.me são de cada loja e não aparecem aqui.</p>
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">Integrações</h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sortIntegrations(health.integrations).map((item) => (
          <IntegrationCard key={item.name} item={item} now={now} />
        ))}
      </div>
    </>
  );
}
