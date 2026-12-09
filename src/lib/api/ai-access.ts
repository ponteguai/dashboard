import { apiFetch } from "./client";
import { ApiError } from "./errors";
import { aiAccessSchema } from "@/lib/schemas/ai-access";
import type { AiAccess } from "./types";

const path = (tenantId: string) => `/tenants/${encodeURIComponent(tenantId)}/ai-access`;

function parse(data: unknown): AiAccess {
  const parsed = aiAccessSchema.safeParse(data);
  if (!parsed.success) throw new ApiError(502, "invalid_response", "The API returned an unexpected AI-access response");
  return parsed.data;
}

export const aiAccess = {
  /** Needs `ai_access:manage` (owner only). `mcp.available` is false while the platform has the MCP server off. */
  get: async (tenantId: string): Promise<AiAccess> => parse(await apiFetch<unknown>(path(tenantId), { tenantId })),

  /** Takes effect on the next tool call of every connected AI client; audited as `tenant.ai_access_changed`. */
  set: async (tenantId: string, enabled: boolean): Promise<AiAccess> => parse(await apiFetch<unknown>(path(tenantId), { method: "PATCH", tenantId, body: { enabled } })),
};
