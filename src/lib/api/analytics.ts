import { apiFetch } from "./client";
import type { AgentFunnel, AgentFunnelParams } from "./types";

export const analytics = {
  /** Funnel from conversation to order to payment, per agent, for the conversations started in the period. Needs `read`. */
  agentFunnel: (tenantId: string, params: AgentFunnelParams = {}) => apiFetch<AgentFunnel>("/analytics/agents", { tenantId, query: { ...params } }),
};
