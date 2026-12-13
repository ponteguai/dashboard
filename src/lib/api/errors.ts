import { formatMegabytes } from "@/lib/domain/uploads";
import { formatBRL } from "@/lib/format/money";

/** "Muitos envios…": says how long to wait when the API told us (`Retry-After`). `subject` replaces the generic opening. */
export function rateLimitedMessage(retryAfterSeconds: number | null | undefined, subject?: string): string {
  if (!retryAfterSeconds) return subject ? `${subject} Aguarde um instante e tente novamente.` : FRIENDLY_BY_CODE.rate_limited!;
  const text = retryAfterSeconds >= 120 ? `${Math.ceil(retryAfterSeconds / 60)} minutos` : retryAfterSeconds === 1 ? "1 segundo" : `${retryAfterSeconds} segundos`;
  return `${subject ?? "Muitas tentativas em pouco tempo."} Tente novamente em ${text}.`;
}

/** Typed error for any failed call to the platform API. Pure module: safe to import anywhere on the server. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** From the `Retry-After` header of 429/503 answers, when present. */
  readonly retryAfterSeconds: number | null;

  /** `error.details` of the envelope (for `tenant_suspended`: `reason`, `suspendedAt`). Never rendered as HTML. */
  readonly details: Record<string, unknown> | null;

  constructor(status: number, code: string, message: string, retryAfterSeconds: number | null = null, details: Record<string, unknown> | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.details = details;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** Builds an ApiError from a non-2xx response body (`{ error: { code, message, details? } }`); tolerates non-JSON bodies. */
export function errorFromResponse(status: number, bodyText: string, retryAfterSeconds: number | null = null): ApiError {
  try {
    const parsed: unknown = JSON.parse(bodyText);
    if (parsed && typeof parsed === "object" && "error" in parsed) {
      const error = (parsed as { error?: { code?: unknown; message?: unknown; details?: unknown } }).error;
      const code = typeof error?.code === "string" ? error.code : "http_error";
      const message = typeof error?.message === "string" ? error.message : `HTTP ${status}`;
      const details = error?.details && typeof error.details === "object" && !Array.isArray(error.details) ? (error.details as Record<string, unknown>) : null;
      return new ApiError(status, code, message, retryAfterSeconds, details);
    }
  } catch {
    // fall through to the generic error
  }
  return new ApiError(status, "http_error", `HTTP ${status}`, retryAfterSeconds);
}

const FRIENDLY_BY_CODE: Record<string, string> = {
  validation_error: "Dados inválidos. Revise os campos e tente novamente.",
  unauthenticated: "Sua sessão expirou. Entre novamente.",
  plan_limit_reached: "Você atingiu o limite do seu plano.",
  forbidden: "Você não tem permissão para realizar esta ação.",
  not_found: "Registro não encontrado.",
  conflict: "Já existe um registro com esses dados.",
  business_rule_violation: "Esta ação não é permitida no estado atual do registro.",
  gateway_error: "O provedor externo não respondeu como esperado. Tente novamente em instantes.",
  rate_limited: "Muitas tentativas em pouco tempo. Aguarde um instante e tente novamente.",
  service_unavailable: "O serviço está temporariamente indisponível. Tente novamente em instantes.",
  tenant_suspended: "Esta conta está suspensa pela plataforma. Fale com o suporte para reativá-la.",
  refund_not_supported:
    "Este pagamento não pode ser reembolsado pelo Pagar.me (por exemplo boleto, ou pedido pago fora do gateway). Devolva o dinheiro ao comprador por outro meio e registre como reembolso manual.",
  network_error: "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.",
  timeout: "O servidor demorou demais para responder. Tente novamente.",
  internal_error: "Ocorreu um erro inesperado no servidor. Tente novamente em instantes.",
};

const FRIENDLY_BY_STATUS: Record<number, string> = {
  400: FRIENDLY_BY_CODE.validation_error!,
  401: FRIENDLY_BY_CODE.unauthenticated!,
  402: FRIENDLY_BY_CODE.plan_limit_reached!,
  403: FRIENDLY_BY_CODE.forbidden!,
  404: FRIENDLY_BY_CODE.not_found!,
  409: FRIENDLY_BY_CODE.conflict!,
  422: FRIENDLY_BY_CODE.business_rule_violation!,
  429: FRIENDLY_BY_CODE.rate_limited!,
  502: FRIENDLY_BY_CODE.gateway_error!,
  503: FRIENDLY_BY_CODE.service_unavailable!,
};

const PLAN_LIMIT_NOUNS: Record<string, [string, string]> = {
  store: ["loja", "lojas"],
  "team member": ["membro da equipe", "membros da equipe"],
  "whatsapp number": ["número de WhatsApp", "números de WhatsApp"],
  "ai agent": ["agente de IA", "agentes de IA"],
};

/** The API's plan-limit message ("the Pro plan allows 2 WhatsApp numbers: upgrade to connect more") in pt-BR. */
function planLimitMessage(plan: string, limit: number, resource: string, monthly: boolean): string {
  const [one, many] = PLAN_LIMIT_NOUNS[resource] ?? ["item", "itens"];
  const allowed = `O plano ${plan} permite ${limit} ${limit === 1 ? one : many}${monthly ? " por mês" : ""}.`;
  return monthly ? `${allowed} Faça upgrade ou aguarde o próximo mês.` : `${allowed} Faça upgrade para ter mais.`;
}

/** Specific API messages (English) with a better pt-BR explanation. First match wins. */
const KNOWN_MESSAGES: Array<[RegExp, (match: RegExpExecArray) => string]> = [
  [
    /the (.+?) plan allows (\d+) (store|team member|WhatsApp number|AI agent)s?( per month)?: upgrade/i,
    (m) => planLimitMessage(m[1]!, Number(m[2]), m[3]!.toLowerCase(), Boolean(m[4])),
  ],
  [/a carrier is required before marking a shipment as posted/i, () => "Informe a transportadora antes de marcar o envio como postado."],
  [/cannot move shipment from (\w+) to (\w+)/i, () => "Essa mudança de status do envio não é permitida."],
  [/shipment is (delivered|cancelled) and can no longer be changed/i, () => "Envios entregues ou cancelados não podem mais ser alterados."],
  [/requested (\d+) but only (\d+) remaining/i, (m) => `Quantidade acima do disponível: pediu ${m[1]}, restam ${m[2]}.`],
  [/cannot create shipments for an order that is/i, () => "Só é possível criar envios para pedidos pagos ou em andamento."],
  [/only pending_payment orders can be marked as paid/i, () => "Só pedidos aguardando pagamento podem ser marcados como pagos."],
  [/order has shipments in progress/i, () => "O pedido tem envios em andamento. Cancele ou conclua os envios antes de cancelar o pedido."],
  [/order is already (cancelled|completed)/i, () => "O pedido já está cancelado ou concluído."],
  [/only pending_payment orders can be charged/i, () => "Só pedidos aguardando pagamento podem receber link de pagamento."],
  [/configure the Pagar\.me credentials of this store first/i, () => "Configure as credenciais do Pagar.me desta loja (aba Pagamentos) antes de continuar: o reembolso pelo gateway usa a chave da loja. Se o dinheiro já foi devolvido por outro meio, registre um reembolso manual."],
  [/configure the Pagar\.me credentials/i, () => "Configure as credenciais do Pagar.me desta loja (aba Pagamentos) antes de gerar o link."],
  [/only paid orders can be refunded/i, () => "Só pedidos pagos podem ser reembolsados."],
  [/nothing is left to refund/i, () => "Não há mais valor a reembolsar neste pedido."],
  [/more than what is still refundable.*?\((\d+) centavos\)/i, (m) => `O valor é maior do que ainda pode ser reembolsado (${formatBRL(Number(m[1]))}).`],
  [/Idempotency-Key was already used for a different refund/i, () => "Esta tentativa de reembolso já foi usada com outros dados. Feche o diálogo e abra de novo para gerar uma nova."],
  [/Idempotency-Key header is required/i, () => "Não foi possível identificar a tentativa de reembolso. Feche o diálogo e tente de novo."],
  [/not paid through the payment gateway/i, () => "Este pedido não foi pago pelo Pagar.me, então o reembolso não pode ser feito pelo gateway. Devolva o dinheiro ao comprador por outro meio e registre como reembolso manual."],
  [/the refund is not stuck yet/i, () => "Este reembolso ainda não está parado: aguarde pelo menos 15 minutos desde o pedido para o Pagar.me confirmar. Depois disso ele pode ser resolvido aqui."],
  [/occurredAt cannot be in the future/i, () => "A data e hora do evento não pode estar no futuro."],
  [/the tracking code does not look like an? (.+?) code(?: \(e\.g\. ([^)]+)\))?[;,.]/i, (m) => `O código de rastreio não parece ser de ${m[1]}${m[2] ? ` (exemplo: ${m[2]})` : ""}. Confira o código ou marque "Usar mesmo assim".`],
  [/carrierCode is not a known carrier|carrierCode must be a carrier code/i, () => "Transportadora desconhecida. Escolha uma da lista ou use \"Outra\"."],
  [/This account is suspended/i, () => "Esta conta está suspensa pela plataforma. Fale com o suporte para reativá-la."],
  [/confirmName does not match the name of the customer|confirmName must be the exact name of the customer/i, () => "O nome digitado não é exatamente o nome do cliente."],
  [/the customer has (\d+) order\(s\) in progress/i, (m) => `Este cliente tem ${m[1]} ${Number(m[1]) === 1 ? "pedido em andamento" : "pedidos em andamento"}. Conclua ou cancele ${Number(m[1]) === 1 ? "esse pedido" : "esses pedidos"} antes de remover os dados.`],
  [/the personal data of this customer was already erased/i, () => "Os dados pessoais deste cliente já foram removidos."],
  [/the personal data of this customer was erased: there is nothing to export/i, () => "Os dados pessoais deste cliente já foram removidos: não há o que exportar."],
  [/the personal data of this customer was erased: it cannot be edited/i, () => "Os dados pessoais deste cliente foram removidos: o cadastro não pode mais ser editado."],
  [/confirmName does not match the tenant name|confirmName must be the exact name/i, () => "O nome digitado não é exatamente o nome da empresa."],
  [/suspend the tenant before deleting it/i, () => "Suspenda a empresa antes de excluí-la."],
  [/being deleted and can no longer be reinstated/i, () => "Esta empresa está sendo excluída e não pode mais ser reativada."],
  [/tenant is already suspended|already suspended/i, () => "Esta empresa já está suspensa."],
  [/tenant is not suspended|not suspended/i, () => "Esta empresa não está suspensa."],
  [/already has a queued job|queued job/i, () => "A conversa já tem uma tarefa na fila: aguarde ela terminar."],
  [/items with a zero price cannot be charged/i, () => "Itens com preço zero não podem ser cobrados por link de pagamento."],
  [/slug "?([^"]*)"? is reserved/i, () => "Este endereço (slug) é reservado. Escolha outro."],
  [/slug must have 3-40 characters/i, () => "O slug deve ter de 3 a 40 caracteres: letras minúsculas, números e hífens simples."],
  [/a store can have at most (\d+) domains/i, (m) => `Cada loja pode ter no máximo ${m[1]} domínios.`],
  [/a store with an external frontend cannot have a custom domain/i,   () => "Esta loja usa um front externo, então não pode ter domínio personalizado. Esvazie o endereço da loja (front externo) antes de adicionar um domínio."],
    [/a store with a custom domain cannot have an external frontend/i, () => "Esta loja tem domínio personalizado, então não pode ter front externo. Remova os domínios antes de cadastrar o endereço da loja."],
  [/custom domains are not enabled on this deployment/i, () => "Domínios próprios não estão habilitados neste ambiente. Fale com o suporte da plataforma."],
  [/enter only the hostname/i, () => "Informe só o domínio, sem https://, caminho, porta nem curinga. Ex.: loja.exemplo.com.br"],
  [/hostname must be a public domain name/i, () => "Use um domínio público: endereços IP, localhost e nomes internos não são aceitos."],
  [/hostname is not a valid domain name|hostname has an invalid length|hostname must be a string/i, () => "Domínio inválido. Use um nome como loja.exemplo.com.br."],
  [/(\S+) and its subdomains cannot be used as a custom domain/i, (m) => `${m[1]} e seus subdomínios não podem ser usados como domínio próprio: a loja já atende em ${m[1]}/<endereço da loja>.`],
  [/domain provider rejected the platform credentials|domain provider account needs attention/i, () => "Não foi possível configurar o domínio por um problema na plataforma. Fale com o suporte."],
  [/domain provider answered with an error/i, () => "O provedor de domínios não respondeu como esperado. Tente novamente em instantes."],
  [/invitation is invalid or has expired/i, () => "Convite inválido, expirado ou já utilizado."],
  [/verify your email address before accepting/i, () => "Confirme seu e-mail antes de aceitar o convite."],
  [/a user can own at most (\d+) tenants/i, (m) => `Você pode ser dono de no máximo ${m[1]} empresas.`],
  [/an order needs at least one item/i, () => "O pedido precisa de pelo menos um item."],
  [/product .* is not available/i, () => "Um dos produtos está inativo e não pode ser vendido."],
  [/shippingAddress/i, () => "Endereço de entrega inválido. Revise os campos destacados."],
  [/^theme\./i, () => "O design tem campos inválidos. Revise os campos destacados."],
  [/images can have at most (\d+) bytes/i, (m) => `A imagem é grande demais: o máximo é ${formatMegabytes(Number(m[1]))}.`],
  [/contentType must be one of/i, () => "Formato de imagem não aceito. Use JPEG, PNG, WebP ou AVIF."],
  [/sizeBytes must be a positive integer|empty upload/i, () => "O arquivo está vazio."],
  [/the file content does not match its declared image type/i, () => "O conteúdo do arquivo não corresponde a uma imagem do tipo informado."],
  [/image uploads are not configured/i, () => "O envio de imagens não está configurado neste servidor. Use a URL da imagem (opção avançada)."],
  [/uploads are temporarily unavailable|image storage is temporarily unavailable/i, () => "O armazenamento de imagens está temporariamente indisponível. Tente novamente em instantes."],
  [/image URL does not reference an image uploaded by this account/i, () => "Uma das imagens não pertence a esta conta. Envie a imagem novamente."],
  [/image was not uploaded yet/i, () => "Uma das imagens ainda não foi enviada. Envie-a de novo antes de salvar."],
];

const ADDRESS_FIELD_MESSAGES: Record<string, string> = {
  recipientName: "Nome do destinatário: informe de 2 a 120 caracteres.",
  postalCode: "CEP: informe os 8 dígitos.",
  street: "Rua: campo obrigatório (até 160 caracteres).",
  number: "Número: campo obrigatório (até 20 caracteres).",
  complement: "Complemento: use no máximo 80 caracteres.",
  neighborhood: "Bairro: campo obrigatório (até 80 caracteres).",
  city: "Cidade: campo obrigatório (até 80 caracteres).",
  state: "UF: escolha um estado brasileiro.",
};

function themeDetail(detail: string): string {
  const max = /at most (\d+) characters/.exec(detail);
  if (max) return `use no máximo ${max[1]} caracteres.`;
  if (/^required$|Required|expected string, received undefined/i.test(detail)) return "campo obrigatório.";
  if (/must look like/i.test(detail)) return "use o formato #rrggbb (ex.: #1a2b3c).";
  if (/no markup or control/i.test(detail)) return "não use < > nem caracteres de controle.";
  if (/Invalid option|expected one of|Invalid enum|Invalid input/i.test(detail)) return "valor não permitido.";
  if (/Unrecognized key/i.test(detail)) return "campo não reconhecido.";
  return "valor inválido.";
}

/** Field errors the API reported (delivery address `shippingAddress.<field>`, design `theme.<path>`), keyed by form field. */
export function apiFieldErrors(message: string): Record<string, string> | undefined {
  const errors: Record<string, string> = {};
  for (const match of message.matchAll(/(?:^|;\s*)shippingAddress\.(\w+)/g)) {
    const field = match[1];
    if (field && field in ADDRESS_FIELD_MESSAGES && !(field in errors)) errors[field] = ADDRESS_FIELD_MESSAGES[field]!;
  }
  // `theme.hero.headline: at most 80 characters` -> `{ "hero.headline": "use no máximo 80 caracteres." }`
  for (const part of message.split(/;\s*/)) {
    const theme = /^theme\.([\w.]+?)(?::|\s)\s*(.*)$/.exec(part.trim());
    if (theme && !(theme[1]! in errors)) errors[theme[1]!] = themeDetail(theme[2] ?? "");
  }
  // A tracking code outside the carrier's usual format: the shipment form then offers "Usar mesmo assim"
  if (/^the tracking code does not look like/i.test(message)) errors.trackingCode = translateApiMessage(message) ?? "O código de rastreio não parece estar no formato da transportadora. Marque \"Usar mesmo assim\" para salvar.";
  // A manual event dated in the future (422 since the API stopped treating it as malformed input): show it on its field
  if (/occurredAt cannot be in the future/i.test(message)) errors.occurredAt = translateApiMessage(message) ?? "A data e hora do evento não pode estar no futuro.";
  // A rejected custom domain (malformed, not public, or the platform's own) belongs to the hostname field
  if (/^hostname (must|is|has)|^enter only the hostname|and its subdomains cannot be used as a custom domain/i.test(message)) {
    errors.hostname = translateApiMessage(message) ?? "Domínio inválido. Use um nome como loja.exemplo.com.br.";
  }
  return Object.keys(errors).length > 0 ? errors : undefined;
}

export function translateApiMessage(message: string): string | null {
  for (const [pattern, build] of KNOWN_MESSAGES) {
    const match = pattern.exec(message);
    if (match) return build(match);
  }
  return null;
}

export interface FriendlyError {
  /** Friendly pt-BR text for the person. */
  message: string;
  /** Original API detail (usually English), when it adds information. */
  detail?: string;
}

export interface ErrorContext {
  /**
   * What a 409 means for the action that failed (a duplicate slug, SKU, domain...). The API's conflict message is the
   * same kind of text for every resource, so only the caller knows which one clashed.
   */
  conflict?: string;
  /** Form field the conflict belongs to (shown inline next to it). */
  conflictField?: string;
  /** Opening sentence for a 429 of this action (e.g. the domain provider's own limit), followed by the wait time. */
  rateLimited?: string;
}

/** Messages for the actions that can hit a unique constraint. */
export const CONFLICT_MESSAGES = {
  storeSlug: "Esse endereço da loja (slug) já está em uso. Escolha outro.",
  productSku: "Já existe um produto com esse SKU.",
  domain: "Esse domínio já está cadastrado.",
  member: "Essa pessoa já é membro ou já foi convidada.",
} as const;

/** Opening of the 429 message when the platform's domain provider limits how many domains can be added. */
export const DOMAIN_RATE_LIMITED = "O provedor de domínios está limitando novas adições no momento.";

/**
 * The text to show for a failed API call: the action's own meaning for a conflict, a known translation, otherwise a
 * generic message per error code.
 */
export function friendlyError(error: ApiError, context: ErrorContext = {}): FriendlyError {
  if (error.code === "conflict" && context.conflict) return { message: context.conflict };
  if (error.status === 429 || error.code === "rate_limited") return { message: rateLimitedMessage(error.retryAfterSeconds, context.rateLimited) };
  const translated = error.code === "conflict" ? null : translateApiMessage(error.message);
  const generic = FRIENDLY_BY_CODE[error.code] ?? FRIENDLY_BY_STATUS[error.status] ?? FRIENDLY_BY_CODE.internal_error!;
  if (translated) return { message: translated };
  const showDetail = error.code === "validation_error" || error.code === "business_rule_violation" || error.code === "conflict";
  return { message: generic, detail: showDetail && error.message ? error.message : undefined };
}
