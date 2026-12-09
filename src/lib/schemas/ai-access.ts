import { z } from "zod";
import type { AiAccess } from "@/lib/api/types";
import { isUsableMcpUrl } from "@/lib/domain/ai-connect";

/**
 * `GET/PATCH /v1/tenants/:id/ai-access`. Tolerant of what the dashboard does not read, strict about what it does.
 * `mcp.url` only counts while `mcp.available` is true and the address is one the instructions can safely embed; a
 * missing or unusable address makes the feature "unavailable" instead of showing a broken page.
 */
export const aiAccessSchema = z
  .object({
    enabled: z.boolean(),
    updatedAt: z.string().nullable(),
    mcp: z.object({ available: z.boolean(), url: z.string().nullable() }),
  })
  .transform((value): AiAccess => {
    const url = value.mcp.available && value.mcp.url !== null && isUsableMcpUrl(value.mcp.url) ? value.mcp.url : null;
    return { enabled: value.enabled, updatedAt: value.updatedAt, mcp: { available: url !== null, url } };
  });

/** Input of `setAiAccessAction` (a boolean, not a form field). */
export const setAiAccessSchema = z.object({ enabled: z.boolean({ error: "Informe se o acesso por IA deve ficar ligado ou desligado." }) });
