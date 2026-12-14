import type { AgentTool, ChannelStatus, ConversationStatus, MessageSender, OrderRequestStatus } from "@/lib/api/types";
import { AGENT_TOOLS } from "@/lib/api/types";
import type { StatusMeta } from "./status";

// Limits enforced by the API (agent domain)
export const AGENT_NAME_MAX = 100;
export const AGENT_PROMPT_MAX = 8000;
export const STAFF_MESSAGE_MAX = 2000;
export const MAX_AGENT_REPLIES_PER_HOUR = 30;

export interface ToolInfo {
  label: string;
  description: string;
}

/** pt-BR explanation of every tool an agent can use (keys are the API's authoritative list). */
export const TOOL_INFO: Record<AgentTool, ToolInfo> = {
  search_catalog: {
    label: "Consultar catálogo",
    description: "Busca produtos da loja, informa os preços atuais e envia as fotos dos produtos quando o cliente pede. É a base para cotar e criar pedidos.",
  },
  quote_cart: {
    label: "Calcular total",
    description: "Soma produtos e quantidades do catálogo para dizer o total ao cliente, sem criar nada.",
  },
  create_order: {
    label: "Criar pedido",
    description: "Cria o pedido do cliente com produtos do catálogo e envia o link de pagamento, depois que o cliente confirma.",
  },
  get_order_status: {
    label: "Consultar pedidos do cliente",
    description: "Informa ao cliente o andamento dos pedidos dele: pagamento, envio e código de rastreio.",
  },
  request_custom_order: {
    label: "Registrar pedido sob consulta",
    description: "Para itens fora do catálogo: cria o pedido sob consulta e o agente pede ao cliente que aguarde a cotação. Você define disponibilidade e preço na tela Pedidos sob consulta.",
  },
  handoff_to_human: {
    label: "Passar para a equipe",
    description: "Transfere a conversa para uma pessoa (reclamações, reembolsos, dúvidas que o agente não sabe responder).",
  },
};

export function isAgentTool(value: string): value is AgentTool {
  return (AGENT_TOOLS as readonly string[]).includes(value);
}

/** Keeps only known tools, without duplicates, in the API's canonical order. */
export function normalizeTools(values: readonly string[]): AgentTool[] {
  const wanted = new Set(values);
  return AGENT_TOOLS.filter((tool) => wanted.has(tool));
}

export const CHANNEL_STATUS: Record<ChannelStatus, StatusMeta> = {
  created: { label: "Criado", tone: "neutral" },
  connecting: { label: "Conectando", tone: "warning" },
  connected: { label: "Conectado", tone: "success" },
  disconnected: { label: "Desconectado", tone: "danger" },
};

export const CONVERSATION_STATUS: Record<ConversationStatus, StatusMeta> = {
  ai: { label: "Com o agente", tone: "info" },
  human: { label: "Com a equipe", tone: "warning" },
  closed: { label: "Encerrada", tone: "neutral" },
};

export const ORDER_REQUEST_STATUS: Record<OrderRequestStatus, StatusMeta> = {
  pending: { label: "Pendente", tone: "warning" },
  approved: { label: "Aprovado", tone: "success" },
  rejected: { label: "Recusado", tone: "neutral" },
};

export const SENDER_LABEL: Record<MessageSender, string> = {
  contact: "Cliente",
  agent: "Agente",
  staff: "Equipe",
};

export const INTEGRATION_LABEL = {
  baileys: "WhatsApp comum (QR Code)",
  cloud: "API oficial do WhatsApp (Cloud)",
} as const;

export const CONVERSATION_STATUSES = ["ai", "human", "closed"] as const;
export const ORDER_REQUEST_STATUSES = ["pending", "approved", "rejected"] as const;

/** Statuses a conversation can be moved to by hand, with the action's label. */
export function conversationActions(current: ConversationStatus): Array<{ status: ConversationStatus; label: string; description: string }> {
  const all = [
    { status: "ai" as const, label: "Devolver ao agente", description: "O agente volta a responder as próximas mensagens do cliente." },
    { status: "human" as const, label: "Assumir conversa", description: "O agente para de responder; só a equipe responde." },
    { status: "closed" as const, label: "Encerrar", description: "Marca a conversa como resolvida. Uma nova mensagem do cliente a reabre." },
  ];
  return all.filter((action) => action.status !== current);
}

/** Digits of a phone as WhatsApp stores it -> readable `+55 11 91234-5678` when it looks Brazilian, else `+<digits>`. */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const match = /^55(\d{2})(9?\d{4})(\d{4})$/.exec(digits);
  if (match) return `+55 ${match[1]} ${match[2]}-${match[3]}`;
  return digits ? `+${digits}` : phone;
}

export interface PhoneSuggestion {
  /** Readable number (`+55 45 99999-0000`), the value that fills the field. */
  phone: string;
  /** Where it comes from: the channel and, when it has one, its agent. */
  label: string;
}

/**
 * Numbers of the store's connected WhatsApp channels, to offer as the store's contact phone: one per number (the first
 * channel wins), each with the channel name and the agent that answers on it.
 */
export function contactPhoneSuggestions(
  storeId: string,
  channels: ReadonlyArray<{ storeId: string; name: string; status: ChannelStatus; phoneNumber: string | null; agentId: string | null }>,
  agents: ReadonlyArray<{ id: string; name: string }>,
): PhoneSuggestion[] {
  const seen = new Set<string>();
  const suggestions: PhoneSuggestion[] = [];
  for (const channel of channels) {
    const digits = channel.phoneNumber?.replace(/\D/g, "") ?? "";
    if (channel.storeId !== storeId || channel.status !== "connected" || digits.length < 8 || seen.has(digits)) continue;
    seen.add(digits);
    const agent = agents.find((candidate) => candidate.id === channel.agentId)?.name;
    suggestions.push({ phone: formatPhone(digits), label: agent ? `${channel.name} · agente ${agent}` : channel.name });
  }
  return suggestions;
}

/** Contact label: name and phone, or just the phone. */
export function contactLabel(contact: { contactName: string | null; contactPhone: string }): string {
  return contact.contactName?.trim() || formatPhone(contact.contactPhone);
}

/** `wa.me` link for a contact phone, or null when there are no digits. */
export function whatsappLink(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/\s]+={0,2})$/;
const MAX_QR_LENGTH = 200_000;

/**
 * The `<img src>` for the QR code returned by the API (Evolution sends `data:image/png;base64,...`; a bare base64 PNG is
 * also accepted). Anything that is not a small base64 raster image is rejected: the value comes from a third-party
 * gateway and must never become an arbitrary URL.
 */
export function qrImageSrc(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.trim();
  if (text.length === 0 || text.length > MAX_QR_LENGTH) return null;
  const dataUrl = IMAGE_DATA_URL_RE.exec(text);
  if (dataUrl) return `data:image/${dataUrl[1]};base64,${(dataUrl[2] ?? "").replace(/\s+/g, "")}`;
  if (BASE64_RE.test(text)) return `data:image/png;base64,${text}`;
  return null;
}

/** A pairing code is shown as typed on the phone (`ABCD-1234`); only letters, digits and dashes are accepted. */
export function sanitizePairingCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const code = value.trim();
  return /^[A-Za-z0-9-]{4,32}$/.test(code) ? code : null;
}

/** Hand-written tool list text for summaries, e.g. "Consultar catálogo, Criar pedido". */
export function toolsSummary(tools: readonly AgentTool[]): string {
  if (tools.length === 0) return "Nenhuma ferramenta (só conversa)";
  if (tools.length === AGENT_TOOLS.length) return "Todas as ferramentas";
  return tools.map((tool) => TOOL_INFO[tool].label).join(", ");
}

/**
 * Starting instructions for a new agent, for store owners who are not technical: the sections a sales agent needs, with the
 * store-specific parts between brackets to fill in. Products, prices and orders come from the tools, not from this text.
 */
export const AGENT_PROMPT_TEMPLATE = `Tom de voz
- Seja cordial e direto, com linguagem simples. Trate o cliente por "você".
- Fale sempre em primeira pessoa ("eu", "vou verificar"), como o atendente da loja, sem se referir à "equipe".
- Use no máximo um emoji por mensagem.

Sobre a loja
- [Em 1 ou 2 frases: o que a loja vende e o que a diferencia.]

Horário de atendimento
- [Ex.: segunda a sexta, das 9h às 18h; sábado, das 9h às 13h.]
- Fora desse horário, avise que você responde no próximo horário de atendimento.

Pagamento
- [Ex.: Pix, cartão de crédito em até 3x sem juros e boleto.]

Entrega e prazos
- [Ex.: enviamos para todo o Brasil pelos Correios; o pedido é postado em até 2 dias úteis após o pagamento.]
- [Ex.: retirada na loja: endereço e horário. Apague esta linha se não houver retirada.]

Trocas e devoluções
- [Ex.: trocas em até 7 dias após o recebimento, com o produto sem uso e na embalagem original.]
- Para iniciar uma troca ou devolução, passe a conversa para a equipe.

Perguntas frequentes
- [Pergunta frequente: resposta.]`;

/** Bracketed parts of the template the owner has not replaced yet (e.g. "[Ex.: ...]"); the agent would repeat them as is. */
export function unfilledTemplateParts(prompt: string): number {
  return prompt.match(/\[[^\]\n]{3,}\]/g)?.length ?? 0;
}
