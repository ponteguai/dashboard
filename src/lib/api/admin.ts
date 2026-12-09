import { apiFetch, apiFetchMeta, apiFetchPage } from "./client";
import { normalizeAdminOverview, normalizeAdminTenant } from "./normalize";
import type { AdminAiJob, AdminAuditLog, AdminDomain, AdminFeePeriod, AdminOverview, AdminRefund, AdminResolvedRefund, AdminTenantDetail, AdminTenantRow, AuditLogFilters, ResolveRefundInput } from "./types";

/**
 * The platform back-office (`/v1/admin/*`). These calls deliberately never pass a `tenantId`: admins act outside any
 * tenant (the API answers 400 when `x-tenant-id` is sent) and there is no impersonation.
 */
export interface Paging {
  limit?: number;
  offset?: number;
}

export const admin = {
  overview: async () => normalizeAdminOverview(await apiFetch<AdminOverview>("/admin/overview")),

  tenants: (params: Paging & { q?: string; status?: string; plan?: string } = {}) => apiFetchPage<AdminTenantRow>("/admin/tenants", { query: { ...params } }),

  tenant: async (tenantId: string) => normalizeAdminTenant(await apiFetch<AdminTenantDetail>(`/admin/tenants/${tenantId}`)),

  suspend: (tenantId: string, reason: string) =>
    apiFetch<{ id: string; status: "active" | "suspended" }>(`/admin/tenants/${tenantId}/suspend`, { method: "POST", body: { reason } }),

  unsuspend: (tenantId: string, reason: string) =>
    apiFetch<{ id: string; status: "active" | "suspended" }>(`/admin/tenants/${tenantId}/unsuspend`, { method: "POST", body: { reason } }),

  auditLogs: (params: Paging & AuditLogFilters & { tenantId?: string } = {}) => apiFetchPage<AdminAuditLog>("/admin/audit-logs", { query: { ...params } }),

  aiJobs: (params: Paging & { status?: string } = {}) => apiFetchPage<AdminAiJob>("/admin/ai-jobs", { query: { ...params } }),

  retryAiJob: (jobId: string) => apiFetch<unknown>(`/admin/ai-jobs/${jobId}/retry`, { method: "POST" }),

  domains: (params: Paging & { status?: string } = {}) => apiFetchPage<AdminDomain>("/admin/domains", { query: { ...params } }),

  feePeriods: (params: Paging & { status?: string } = {}) => apiFetchPage<AdminFeePeriod>("/admin/billing/fee-periods", { query: { ...params } }),

  /** Refunds across tenants, oldest first; the API defaults to `pending`. */
  refunds: (params: Paging & { status?: string } = {}) => apiFetchPage<AdminRefund>("/admin/refunds", { query: { ...params } }),

  /**
   * Closes a refund stuck in `pending` (only after the admin checked the gateway: the API reads nothing from it). A
   * repeat of the same outcome answers 200 with `Idempotent-Replayed: true`.
   */
  async resolveRefund(refundId: string, input: ResolveRefundInput): Promise<{ refund: AdminResolvedRefund; replayed: boolean }> {
    const { data, headers } = await apiFetchMeta<AdminResolvedRefund>(`/admin/refunds/${refundId}/resolve`, { method: "POST", body: input });
    return { refund: data, replayed: headers.get("idempotent-replayed") === "true" };
  },
};
