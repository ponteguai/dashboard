import { apiFetch, apiFetchPage } from "./client";
import type {
  Agent,
  AgentInput,
  ApprovedOrder,
  Channel,
  ChannelPairing,
  ChatMessage,
  Conversation,
  ConversationStatus,
  CreateChannelInput,
  OrderRequest,
  OrderRequestStatus,
} from "./types";

export const agents = {
  list: (tenantId: string) => apiFetch<Agent[]>("/agents", { tenantId }),
  create: (tenantId: string, input: AgentInput & { name: string }) => apiFetch<Agent>("/agents", { method: "POST", tenantId, body: input }),
  update: (tenantId: string, agentId: string, input: AgentInput) => apiFetch<Agent>(`/agents/${agentId}`, { method: "PATCH", tenantId, body: input }),
  remove: (tenantId: string, agentId: string) => apiFetch<void>(`/agents/${agentId}`, { method: "DELETE", tenantId }),
};

export const channels = {
  list: (tenantId: string) => apiFetch<Channel[]>("/channels", { tenantId }),

  create: (tenantId: string, input: CreateChannelInput) =>
    apiFetch<{ channel: Channel } & ChannelPairing>("/channels", { method: "POST", tenantId, body: input }),

  update: (tenantId: string, channelId: string, input: { name?: string; agentId?: string | null }) =>
    apiFetch<Channel>(`/channels/${channelId}`, { method: "PATCH", tenantId, body: input }),

  /** Asks the gateway for a fresh QR / pairing code and syncs the connection status. */
  connect: (tenantId: string, channelId: string) =>
    apiFetch<{ status: Channel["status"] } & ChannelPairing>(`/channels/${channelId}/connect`, { method: "POST", tenantId }),

  remove: (tenantId: string, channelId: string) => apiFetch<void>(`/channels/${channelId}`, { method: "DELETE", tenantId }),
};

export interface ListParams {
  status?: string;
  limit?: number;
  offset?: number;
}

export const conversations = {
  /** A page of conversations plus the total matching the filter (`X-Total-Count`, null when missing). */
  list: (tenantId: string, params: ListParams & { status?: ConversationStatus } = {}) =>
    apiFetchPage<Conversation>("/conversations", { tenantId, query: { ...params } }),

  /** Oldest message first. */
  messages: (tenantId: string, conversationId: string, limit = 100) =>
    apiFetch<{ conversation: Conversation; messages: ChatMessage[] }>(`/conversations/${conversationId}/messages`, { tenantId, query: { limit } }),

  /** Sending as a person puts the conversation in `human`. */
  send: (tenantId: string, conversationId: string, text: string) =>
    apiFetch<ChatMessage>(`/conversations/${conversationId}/messages`, { method: "POST", tenantId, body: { text } }),

  setStatus: (tenantId: string, conversationId: string, status: ConversationStatus) =>
    apiFetch<void>(`/conversations/${conversationId}`, { method: "PATCH", tenantId, body: { status } }),
};

export const orderRequests = {
  /** A page of order requests plus the total matching the filter (`X-Total-Count`, null when missing). */
  list: (tenantId: string, params: ListParams & { status?: OrderRequestStatus } = {}) =>
    apiFetchPage<OrderRequest>("/order-requests", { tenantId, query: { ...params } }),

  /** One price per requested item, in order. Creates the real order (pending payment) and, unless told otherwise, sends the quote to the customer on WhatsApp. */
  approve: (tenantId: string, requestId: string, unitPricesCents: number[], notifyCustomer = true) =>
    apiFetch<ApprovedOrder>(`/order-requests/${requestId}/approve`, { method: "POST", tenantId, body: { unitPricesCents, notifyCustomer } }),

  reject: (tenantId: string, requestId: string) => apiFetch<void>(`/order-requests/${requestId}/reject`, { method: "POST", tenantId }),
};
