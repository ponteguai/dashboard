import { apiFetchPage, apiFetchRaw } from "./client";
import type { AuditLog, AuditLogFilters } from "./types";

export interface AuditListParams extends AuditLogFilters {
  limit?: number;
  offset?: number;
}

export const audit = {
  /** Newest first; the total (`X-Total-Count`) follows the same filters. Needs `audit:read`. */
  list: (tenantId: string, params: AuditListParams = {}) => apiFetchPage<AuditLog>("/audit-logs", { tenantId, query: { ...params } }),

  /**
   * The CSV as an upstream response to stream through a route handler (the bearer stays on the server). At most 10,000
   * rows; `X-Export-Truncated: true` says more matched. The export itself is written to the audit log.
   */
  exportCsv: (tenantId: string, params: AuditLogFilters = {}) =>
    apiFetchRaw("/audit-logs/export", { tenantId, query: { ...params }, accept: "text/csv", timeoutMs: 60_000 }),
};
