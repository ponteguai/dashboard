import type { AuditActorType, AuditLog, AuditLogFilters } from "@/lib/api/types";
import { statusMeta, type StatusKind } from "./status";
import { refundReasonLabel } from "./refunds";
import { formatBRL } from "@/lib/format/money";

// ---------------------------------------------------------------- humanized actions

/** Every action the API writes today (`AUDIT_ACTIONS`), in pt-BR. Unknown ones (a newer API) show their raw name. */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  "tenant.created": "Empresa criada",
  "tenant.suspended": "Empresa suspensa pela plataforma",
  "tenant.unsuspended": "Suspensão da empresa removida",
  "tenant.ai_access_changed": "Acesso por IA alterado",
  "member.invited": "Convite enviado",
  "member.invitation_revoked": "Convite revogado",
  "member.invitation_accepted": "Convite aceito",
  "member.role_changed": "Função de membro alterada",
  "member.removed": "Membro removido",
  "store.created": "Loja criada",
  "store.updated": "Loja atualizada",
  "store.status_changed": "Status da loja alterado",
  "store.theme_published": "Design da loja publicado",
  "store.theme_removed": "Design da loja removido",
  "store.product_published": "Produto publicado na loja",
  "store.product_unpublished": "Produto retirado da loja",
  "product.created": "Produto criado",
  "product.updated": "Produto atualizado",
  "customer.created": "Cliente criado",
  "customer.updated": "Cliente atualizado",
  "customer.exported": "Dados pessoais do cliente exportados",
  "customer.erased": "Dados pessoais do cliente removidos (LGPD)",
  "order.created": "Pedido criado",
  "order.updated": "Pedido atualizado",
  "order.marked_paid": "Pedido marcado como pago",
  "order.cancelled": "Pedido cancelado",
  "order.share_link_created": "Link de acompanhamento gerado",
  "order.payment_link_created": "Link de pagamento gerado",
  "order.refund.requested": "Reembolso solicitado",
  "order.refund.succeeded": "Reembolso concluído",
  "order.refund.failed": "Reembolso falhou",
  "shipment.created": "Envio criado",
  "shipment.updated": "Envio atualizado",
  "shipment.event_added": "Evento de envio adicionado",
  "shipment.events_received": "Eventos recebidos da transportadora",
  "gateway_credentials.saved": "Credenciais do Pagar.me salvas",
  "domain.added": "Domínio adicionado",
  "domain.verified": "Domínio verificado",
  "domain.removed": "Domínio removido",
  "billing.checkout_started": "Assinatura iniciada (checkout)",
  "billing.portal_opened": "Portal de cobrança aberto",
  "billing.subscription_changed": "Assinatura alterada",
  "agent.created": "Agente criado",
  "agent.updated": "Agente atualizado",
  "agent.deleted": "Agente excluído",
  "channel.created": "Canal criado",
  "channel.updated": "Canal atualizado",
  "channel.deleted": "Canal excluído",
  "conversation.status_changed": "Status da conversa alterado",
  "conversation.staff_replied": "Resposta da equipe na conversa",
  "order_request.approved": "Pedido sob consulta aprovado",
  "order_request.rejected": "Pedido sob consulta recusado",
  "audit.exported": "Atividade exportada (CSV)",
  "admin.tenant.viewed": "Empresa consultada pela plataforma",
  "admin.ai_job.retried": "Tarefa de IA reenfileirada",
  "admin.refund.resolved": "Reembolso pendente resolvido pela plataforma",
  "admin.billing.plan_granted": "Plano concedido pela plataforma",
  "admin.billing.plan_grant_revoked": "Concessão de plano revogada pela plataforma",
};

export const actionLabel = (action: string): string => AUDIT_ACTION_LABELS[action] ?? action;

/** Prefixes of the `action` filter (`order.` matches `order.refund.requested`). */
export const AUDIT_ACTION_GROUPS: Array<{ prefix: string; label: string }> = [
  { prefix: "order.", label: "Pedidos (inclui reembolsos)" },
  { prefix: "order.refund.", label: "Reembolsos" },
  { prefix: "shipment.", label: "Envios" },
  { prefix: "product.", label: "Produtos" },
  { prefix: "customer.", label: "Clientes" },
  { prefix: "store.", label: "Lojas" },
  { prefix: "domain.", label: "Domínios" },
  { prefix: "gateway_credentials.", label: "Credenciais de pagamento" },
  { prefix: "member.", label: "Equipe e convites" },
  { prefix: "billing.", label: "Assinatura" },
  { prefix: "agent.", label: "Agentes" },
  { prefix: "channel.", label: "Canais" },
  { prefix: "conversation.", label: "Conversas" },
  { prefix: "order_request.", label: "Pedidos sob consulta" },
  { prefix: "tenant.", label: "Empresa" },
  { prefix: "tenant.ai_access", label: "Acesso por IA" },
  { prefix: "audit.", label: "Exportações" },
];

export const ACTOR_TYPE_LABELS: Record<AuditActorType, string> = {
  user: "Membro da equipe",
  platform_admin: "Plataforma",
  system: "Sistema",
  webhook: "Integração (webhook)",
  mcp: "IA",
};

export const actorTypeLabel = (type: string): string => ACTOR_TYPE_LABELS[type as AuditActorType] ?? type;

/** Color of the actor badge: the platform's staff and AI clients stand out from team members and integrations. */
export const actorTypeTone = (type: string): "neutral" | "info" | "warning" | "success" => (type === "platform_admin" ? "warning" : type === "user" ? "neutral" : type === "mcp" ? "success" : "info");

export const ENTITY_TYPE_LABELS: Record<string, string> = {
  tenant: "Empresa",
  member: "Membro",
  invitation: "Convite",
  store: "Loja",
  store_theme: "Design da loja",
  store_product: "Produto na loja",
  product: "Produto",
  customer: "Cliente",
  order: "Pedido",
  payment: "Pagamento",
  refund: "Reembolso",
  shipment: "Envio",
  shipment_event: "Evento de envio",
  gateway_credentials: "Credenciais de pagamento",
  domain: "Domínio",
  subscription: "Assinatura",
  billing_session: "Sessão de cobrança",
  agent: "Agente",
  channel: "Canal",
  conversation: "Conversa",
  order_request: "Pedido sob consulta",
  audit_export: "Exportação",
  ai_job: "Tarefa de IA",
  admin_view: "Consulta administrativa",
};

export const entityTypeLabel = (type: string): string => ENTITY_TYPE_LABELS[type] ?? type;

/** Who did it, as the log shows it: the name/masked e-mail kept at that moment, else the kind of actor. */
export function actorDisplay(log: Pick<AuditLog, "actorType" | "actorLabel" | "actorId">): string {
  if (log.actorLabel) return log.actorLabel;
  if (log.actorType === "webhook" && log.actorId) return `Integração: ${log.actorId}`;
  return actorTypeLabel(log.actorType);
}

// ---------------------------------------------------------------- links to the entity

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === "string" && UUID_RE.test(value);

/** The screen of the entity when there is one (and the id is a real uuid), else null. Never builds a link from free text. */
export function entityHref(log: Pick<AuditLog, "entityType" | "entityId" | "storeId" | "changes">): string | null {
  const id = log.entityId;
  const orderRef = log.changes ? changedValue(log.changes, "orderId") : null;
  const orderId = isUuid(orderRef) ? orderRef : null;
  switch (log.entityType) {
    case "order":
      return isUuid(id) ? `/orders/${id}` : null;
    case "refund":
    case "payment":
      return orderId ? `/orders/${orderId}` : null;
    case "shipment":
    case "shipment_event":
      return orderId ? `/orders/${orderId}` : null;
    case "product":
      return isUuid(id) ? `/products/${id}` : null;
    case "customer":
      return isUuid(id) ? `/customers/${id}` : null;
    case "store":
    case "store_theme":
      return isUuid(id) ? `/stores/${id}${log.entityType === "store_theme" ? "?tab=appearance" : ""}` : null;
    case "store_product":
      return isUuid(log.storeId) ? `/stores/${log.storeId}?tab=products` : null;
    case "domain":
      return isUuid(log.storeId) ? `/stores/${log.storeId}?tab=appearance` : null;
    case "gateway_credentials":
      return isUuid(log.storeId) ? `/stores/${log.storeId}?tab=payments` : null;
    case "agent":
      return isUuid(id) ? `/agents/${id}` : null;
    case "channel":
      return "/channels";
    case "conversation":
      return isUuid(id) ? `/conversations/${id}` : null;
    case "order_request":
      return "/order-requests?status=approved";
    case "member":
    case "invitation":
      return "/team";
    case "subscription":
    case "billing_session":
    case "plan_grant":
      return "/settings/billing";
    default:
      return null;
  }
}

// ---------------------------------------------------------------- changes

const FIELD_LABELS: Record<string, string> = {
  name: "Nome",
  slug: "Endereço (slug)",
  status: "Status",
  role: "Função",
  userId: "Usuário",
  emailMasked: "E-mail",
  reason: "Motivo",
  plan: "Plano",
  planKey: "Plano",
  description: "Descrição",
  primaryColor: "Cor principal",
  logoUrl: "Logo",
  externalFrontendUrl: "Endereço da loja (front externo)",
  allowedOrigins: "Origens também permitidas",
  notifyBuyersOnShipment: "Avisar comprador sobre envios",
  notifyBuyersOnRefund: "Avisar comprador sobre reembolsos",
  notifyBuyersWhatsappOnOrder: "Avisar comprador por WhatsApp sobre pedidos",
  notifyBuyersWhatsappOnShipment: "Avisar comprador por WhatsApp sobre envios",
  notifyBuyersWhatsappOnRefund: "Avisar comprador por WhatsApp sobre reembolsos",
  notifyBuyersWhatsappOnUnpaid: "Lembrar comprador por WhatsApp sobre pedido não pago",
  handoffAlertPhone: "Número para avisos da equipe",
  published: "Publicado",
  themeVersion: "Versão do design",
  productId: "Produto",
  visible: "Visível",
  priceCents: "Preço",
  position: "Posição",
  sku: "SKU",
  active: "Ativo",
  retailPriceCents: "Preço de varejo",
  wholesalePriceCents: "Preço de atacado",
  imageCount: "Imagens",
  kind: "Tipo",
  totalCents: "Total",
  storeId: "Loja",
  itemCount: "Itens",
  paymentStatus: "Status do pagamento",
  refundedCents: "Total reembolsado",
  amountCents: "Valor",
  provider: "Provedor",
  source: "Origem",
  manual: "Manual",
  failureCode: "Código da falha",
  orderId: "Pedido",
  carrier: "Transportadora",
  carrierCode: "Código da transportadora",
  trackingCode: "Código de rastreio",
  estimatedDeliveryDate: "Previsão de entrega",
  shipmentId: "Envio",
  visibleToBuyer: "Visível ao comprador",
  recorded: "Registrados",
  duplicates: "Repetidos",
  hostname: "Domínio",
  cancelAtPeriodEnd: "Cancelar no fim do período",
  model: "Modelo",
  enabledTools: "Ferramentas",
  integration: "Integração",
  agentId: "Agente",
  attempts: "Tentativas",
  rows: "Linhas",
  truncated: "Truncado",
  filters: "Filtros",
  section: "Seção",
  contactEmail: "E-mail de contato",
  contactPhone: "Telefone de contato",
  contactName: "Nome do contato",
  shippingAddress: "Endereço de entrega",
  notes: "Observações",
  orders: "Pedidos",
  conversations: "Conversas",
  messages: "Mensagens",
  orderRequests: "Pedidos sob consulta",
  email: "E-mail",
  phone: "Telefone",
  temperature: "Temperatura",
  systemPrompt: "Instruções do agente",
  resolutionNote: "Nota da resolução",
  expiresAt: "Válido até",
  aiAccessEnabled: "Acesso por IA",
  mode: "Modo da chave",
};

export const fieldLabel = (key: string): string => FIELD_LABELS[key] ?? key;

/** `mode` of `gateway_credentials.saved`: derived from the key prefix, never the key. */
const KEY_MODE_LABELS: Record<string, string> = { test: "Teste (sandbox)", live: "Produção" };

const STATUS_KIND: Record<string, StatusKind> = {
  order: "order",
  shipment: "shipment",
  shipment_event: "shipment",
  payment: "payment",
  refund: "refund",
  store: "store",
  tenant: "store",
  domain: "domain",
  conversation: "conversation",
  order_request: "orderRequest",
  subscription: "subscription",
  channel: "channel",
};

export interface ChangeRow {
  key: string;
  label: string;
  /** The log recorded a value before the change (updates and deletes). */
  hasBefore: boolean;
  /** The log recorded a value after the change (creates and updates). */
  hasAfter: boolean;
  before?: string;
  after?: string;
  /** The API cut the text (or kept none because it was long). */
  truncated: boolean;
}

export interface ChangeSummary {
  rows: ChangeRow[];
  /** Pt-BR labels of changed fields whose values the API deliberately does not store (personal data and the like). */
  redacted: string[];
  /** Which columns the table needs: creates have no "antes", deletes no "depois". */
  showBefore: boolean;
  showAfter: boolean;
}

/** A scalar/array value of `changes`, readable: money for `*Cents`, Sim/Não, status labels, comma lists. */
export function formatChangeValue(key: string, value: unknown, entityType = ""): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (typeof value === "number") return /Cents$/.test(key) ? formatBRL(value) : String(value);
  if (Array.isArray(value)) return value.length === 0 ? "—" : value.map((item) => formatChangeValue(key, item, entityType)).join(", ");
  if (typeof value === "string") {
    if ((key === "status" || key === "paymentStatus") && (STATUS_KIND[entityType] || key === "paymentStatus")) {
      return statusMeta(key === "paymentStatus" ? "payment" : (STATUS_KIND[entityType] as StatusKind), value).label;
    }
    if (key === "reason" && entityType === "refund") return refundReasonLabel(value);
    if (key === "mode" && entityType === "gateway_credentials") return KEY_MODE_LABELS[value] ?? value;
    return value;
  }
  return JSON.stringify(value);
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The "Alterações" view. The API records `{ field: { before?, after?, truncated? } }`: updates carry both sides (only
 * the fields that changed), creates only `after`, deletes only `before`; a long text keeps no value and only
 * `{ truncated: true }`. `redactedFields` lists, by name only, the changed fields whose values are not stored.
 * A plain value (not a before/after object) is shown as "depois", so an unexpected shape never breaks the screen.
 */
export function changeSummary(changes: Record<string, unknown> | null | undefined, entityType = ""): ChangeSummary {
  const rows: ChangeRow[] = [];
  let redacted: string[] = [];
  for (const [key, value] of Object.entries(changes ?? {})) {
    if (key === "redactedFields") {
      redacted = Array.isArray(value) ? value.filter((name): name is string => typeof name === "string").map(fieldLabel) : [];
      continue;
    }
    if (isRecord(value) && ("before" in value || "after" in value || "truncated" in value)) {
      const hasBefore = "before" in value;
      const hasAfter = "after" in value;
      rows.push({
        key,
        label: fieldLabel(key),
        hasBefore,
        hasAfter,
        ...(hasBefore ? { before: formatChangeValue(key, value.before, entityType) } : {}),
        ...(hasAfter ? { after: formatChangeValue(key, value.after, entityType) } : {}),
        truncated: value.truncated === true,
      });
      continue;
    }
    rows.push({ key, label: fieldLabel(key), hasBefore: false, hasAfter: true, after: formatChangeValue(key, value, entityType), truncated: false });
  }
  return {
    rows,
    redacted,
    showBefore: rows.some((row) => row.hasBefore),
    // A row with neither side (a long text that kept nothing) still needs a cell to carry the "truncated" marker
    showAfter: rows.some((row) => row.hasAfter || !row.hasBefore),
  };
}

/** The `after` (else `before`) value of one field, tolerating a plain value; undefined when absent. */
export function changedValue(changes: Record<string, unknown> | null | undefined, key: string): unknown {
  const entry = changes?.[key];
  if (isRecord(entry) && ("after" in entry || "before" in entry)) return "after" in entry ? entry.after : entry.before;
  return entry;
}

// ---------------------------------------------------------------- filters (URL <-> API)

export const AUDIT_ACTOR_TYPES: AuditActorType[] = ["user", "platform_admin", "system", "webhook", "mcp"];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDay(value: string): boolean {
  if (!DAY_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Start of the day in Brasília (UTC-3) as an ISO instant. */
export const dayStartIso = (day: string): string => new Date(`${day}T00:00:00-03:00`).toISOString();
/** Last millisecond of the day in Brasília as an ISO instant. */
export const dayEndIso = (day: string): string => new Date(`${day}T23:59:59.999-03:00`).toISOString();

export interface AuditFilterForm {
  actor?: string;
  actorType?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  storeId?: string;
  /** `YYYY-MM-DD`, as typed in the date inputs. */
  from?: string;
  to?: string;
}

const first = (value: string | string[] | undefined): string | undefined => {
  const text = (Array.isArray(value) ? value[0] : value)?.trim();
  return text ? text : undefined;
};

/** Reads and sanitizes the filters of the URL: anything invalid is dropped (never forwarded to the API). */
export function parseAuditFilterForm(params: Record<string, string | string[] | undefined>): AuditFilterForm {
  const form: AuditFilterForm = {};
  const actor = first(params.actor);
  if (actor && actor.length <= 80) form.actor = actor;
  const actorType = first(params.actorType);
  if (actorType && (AUDIT_ACTOR_TYPES as string[]).includes(actorType)) form.actorType = actorType;
  const action = first(params.action)?.toLowerCase();
  if (action && /^[a-z0-9_.]{1,60}$/.test(action)) form.action = action;
  const entityType = first(params.entityType)?.toLowerCase();
  if (entityType && /^[a-z_]{1,40}$/.test(entityType)) form.entityType = entityType;
  const entityId = first(params.entityId);
  if (entityId && /^[A-Za-z0-9._:-]{1,80}$/.test(entityId)) form.entityId = entityId;
  const storeId = first(params.storeId);
  if (storeId && isUuid(storeId)) form.storeId = storeId;
  const from = first(params.from);
  if (from && validDay(from)) form.from = from;
  const to = first(params.to);
  if (to && validDay(to)) form.to = to;
  if (form.from && form.to && form.from > form.to) delete form.to; // an inverted range would match nothing: keep the start
  return form;
}

/** The API's query: dates become whole-day instants in Brasília, so `to` includes the entire last day. */
export function toAuditApiFilters(form: AuditFilterForm): AuditLogFilters {
  const { from, to, ...rest } = form;
  return { ...rest, ...(from ? { from: dayStartIso(from) } : {}), ...(to ? { to: dayEndIso(to) } : {}) };
}

export const hasAuditFilters = (form: AuditFilterForm): boolean => Object.keys(form).length > 0;

/** `atividade-2026-12-07.csv` (the day in Brasília), for the download name. */
export function exportFileName(now: Date = new Date()): string {
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return `atividade-${day}.csv`;
}
