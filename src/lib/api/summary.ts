import "server-only";
import { cache } from "react";
import { dashboard } from "./account";
import type { DashboardSummary } from "./types";

/** One `/v1/dashboard/summary` call per request and tenant, shared by the layout (sidebar badges) and the home page. */
export const getDashboardSummary = cache((tenantId: string): Promise<DashboardSummary> => dashboard.summary(tenantId));
