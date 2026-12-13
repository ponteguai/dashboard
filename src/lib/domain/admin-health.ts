import type { AdminHealth, AdminIntegrationHealth, IntegrationName, IntegrationState, PlatformHealthStatus } from "@/lib/api/types";
import type { StatusMeta } from "./status";

export const HEALTH_STATUS: Record<PlatformHealthStatus, StatusMeta & { title: string }> = {
  ok: { label: "Operacional", tone: "success", title: "Plataforma operacional" },
  degraded: { label: "Degradada", tone: "warning", title: "Plataforma degradada" },
  down: { label: "Fora do ar", tone: "danger", title: "Plataforma fora do ar" },
};

export const healthStatusMeta = (status: string) => HEALTH_STATUS[status as PlatformHealthStatus] ?? { label: status, tone: "neutral" as const, title: status };

export const INTEGRATION_STATE: Record<IntegrationState, StatusMeta> = {
  ok: { label: "Funcionando", tone: "success" },
  failing: { label: "Falhando", tone: "danger" },
  down: { label: "Fora do ar", tone: "danger" },
  disabled: { label: "Não configurada", tone: "neutral" },
  unknown: { label: "Sem dados", tone: "info" },
};

export const integrationStateMeta = (state: string): StatusMeta => INTEGRATION_STATE[state as IntegrationState] ?? { label: state, tone: "neutral" };

export const INTEGRATION_LABEL: Record<IntegrationName, string> = {
  database: "Banco de dados",
  redis: "Redis",
  llm: "Modelo de linguagem (agentes)",
  design_llm: "Modelo de design",
  evolution: "WhatsApp (Evolution)",
  email: "E-mail",
  stripe: "Stripe (assinaturas)",
  storage: "Armazenamento de imagens",
  vercel_domains: "Domínios próprios (Vercel)",
  clerk: "Clerk (login)",
  sentry: "Sentry (erros)",
  mcp_server: "Servidor MCP",
};

export const integrationLabel = (name: string): string => INTEGRATION_LABEL[name as IntegrationName] ?? name;

/** Integrations with a live check (`POST /v1/admin/health/check/:integration`). */
export const LIVE_CHECKS = ["llm", "evolution"] as const;
export type LiveCheck = (typeof LIVE_CHECKS)[number];
export const hasLiveCheck = (name: string): name is LiveCheck => (LIVE_CHECKS as readonly string[]).includes(name);

const DETAIL_LABEL: Record<string, string> = {
  host: "Host",
  model: "Modelo",
  keySet: "Chave configurada",
  gatekeeperPrefix: "Prefixo do gatekeeper",
  providers: "Provedores (ordem de failover)",
  fromSet: "Remetente configurado",
  billing: "Cobrança ativa",
  mode: "Modo",
  webhookSecretSet: "Segredo do webhook configurado",
  provider: "Provedor",
  bucket: "Bucket",
  platformDomain: "Domínio da plataforma",
  team: "Projeto de time",
  authorizedParties: "Origens autorizadas",
  mcpEnabled: "MCP da API ativo",
  environment: "Ambiente",
  url: "Endereço verificado",
  version: "Versão",
  latencyMs: "Latência (ms)",
  poolMax: "Conexões (máx.)",
  tls: "TLS",
};

/** The configuration facts of an integration as label/value pairs (null values are skipped). */
export function integrationDetails(details: AdminIntegrationHealth["details"]): Array<{ key: string; label: string; value: string }> {
  return Object.entries(details)
    .filter(([, value]) => value !== null && value !== "")
    .map(([key, value]) => ({ key, label: DETAIL_LABEL[key] ?? key, value: typeof value === "boolean" ? (value ? "Sim" : "Não") : String(value) }));
}

/** pt-BR sentence for a reason of the overall status (the API's English message is the fallback). */
export function healthReasonText(reason: AdminHealth["reasons"][number]): string {
  switch (reason.code) {
    case "database_unreachable":
      return "O banco de dados não responde.";
    case "migrations_pending":
      return "Há migrações pendentes: o banco não está atualizado para esta versão da API.";
    case "signals_unavailable":
      return "As consultas de saúde no banco falharam: tarefas de IA, domínios e taxas estão sem dados.";
    case "redis_unreachable":
      return "O Redis não responde: os limites de requisição passam a valer só por processo.";
    case "integration_failing":
      return `${integrationLabel(reason.integration ?? "")}: a última chamada falhou.`;
    case "mcp_unreachable":
      return "O servidor MCP não responde.";
    case "ai_jobs_dead":
      return "Tarefas de IA morreram nas últimas 24 h: clientes ficaram sem resposta.";
    case "ai_queue_backlog":
      return "A fila de respostas da IA está parada: há tarefas vencidas esperando para serem processadas.";
    default:
      return reason.message;
  }
}

/** `agora mesmo`, `há 5 min`, `há 3 h`, `há 2 dias`; an em dash when there is no date. */
export function formatTimeAgo(value: string | null | undefined, now: Date = new Date()): string {
  if (!value) return "—";
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return "—";
  const seconds = Math.max(0, Math.round((now.getTime() - at.getTime()) / 1000));
  if (seconds < 60) return "agora mesmo";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  return `há ${days} ${days === 1 ? "dia" : "dias"}`;
}

/** `8 min`, `5 h 12 min`, `3 d 4 h`. */
export function formatUptime(totalSeconds: number): string {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days} d ${hours % 24} h`;
  if (hours > 0) return `${hours} h ${minutes % 60} min`;
  return `${minutes} min`;
}

/** Problems first (down, failing), then the working ones, then those without data, the unconfigured last. */
export function sortIntegrations(items: readonly AdminIntegrationHealth[]): AdminIntegrationHealth[] {
  const rank: Record<string, number> = { down: 0, failing: 1, ok: 2, unknown: 3, disabled: 4 };
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => (rank[a.item.state] ?? 5) - (rank[b.item.state] ?? 5) || a.index - b.index)
    .map(({ item }) => item);
}
