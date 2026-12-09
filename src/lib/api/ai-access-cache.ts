import "server-only";
import { cache } from "react";
import { aiAccess } from "./ai-access";
import type { AiAccess } from "./types";

/** One `GET /ai-access` per request and tenant, shared by the layout (the "Conectar IA" menu entry) and the pages. Owner only. */
export const getAiAccess = cache((tenantId: string): Promise<AiAccess> => aiAccess.get(tenantId));
