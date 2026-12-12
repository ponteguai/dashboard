import { apiFetch, apiFetchMeta, apiFetchPage } from "./client";
import { isApiError } from "./errors";
import { normalizeAdminOverview, normalizeAdminTenant } from "./normalize";
import { parseTotalCount } from "./page";
import type {
  AdminAiJob,
  AdminAnnouncement,
  AdminAnnouncementDetail,
  AdminAnnouncementPreview,
  AdminAiUsage,
  AdminChannel,
  AdminAuditLog,
  AdminDomain,
  AdminFeePeriod,
  AdminHealth,
  AdminIntegrationCheck,
  AdminOverview,
  AdminPlan,
  AdminPlanGrant,
  AdminPlanPriceChange,
  AdminRefund,
  AdminResolvedRefund,
  AdminTenantDeletion,
  AdminSearchResponse,
  AdminTenantDetail,
  AdminTenantPlanGrants,
  AdminTenantRow,
  AuditLogFilters,
  CreateAnnouncementInput,
  CreatePlanInput,
  GrantPlanInput,
  ResolveRefundInput,
  UpdateAnnouncementInput,
  UpdatePlanInput,
} from "./types";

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

  /** Global search ("who owns the store `teste`?"): `q` must have 2-100 characters. Not paginated. */
  search: (q: string) => apiFetch<AdminSearchResponse>("/admin/search", { query: { q } }),

  suspend: (tenantId: string, reason: string) =>
    apiFetch<{ id: string; status: "active" | "suspended" }>(`/admin/tenants/${tenantId}/suspend`, { method: "POST", body: { reason } }),

  unsuspend: (tenantId: string, reason: string) =>
    apiFetch<{ id: string; status: "active" | "suspended" }>(`/admin/tenants/${tenantId}/unsuspend`, { method: "POST", body: { reason } }),

  /** Starts (or resumes) the irreversible deletion of a suspended company; answers 202 with the progress. */
  deleteTenant: (tenantId: string, confirmName: string) =>
    apiFetch<AdminTenantDeletion>(`/admin/tenants/${tenantId}/delete`, { method: "POST", body: { confirmName } }),

  /** The deletion's progress or record; null when none was ever requested (404). */
  tenantDeletion: async (tenantId: string): Promise<AdminTenantDeletion | null> => {
    try {
      return await apiFetch<AdminTenantDeletion>(`/admin/tenants/${tenantId}/deletion`);
    } catch (error) {
      if (isApiError(error) && error.status === 404) return null;
      throw error;
    }
  },

  auditLogs: (params: Paging & AuditLogFilters & { tenantId?: string } = {}) => apiFetchPage<AdminAuditLog>("/admin/audit-logs", { query: { ...params } }),

  aiJobs: (params: Paging & { status?: string } = {}) => apiFetchPage<AdminAiJob>("/admin/ai-jobs", { query: { ...params } }),

  retryAiJob: (jobId: string) => apiFetch<unknown>(`/admin/ai-jobs/${jobId}/retry`, { method: "POST" }),

  domains: (params: Paging & { status?: string } = {}) => apiFetchPage<AdminDomain>("/admin/domains", { query: { ...params } }),

  feePeriods: (params: Paging & { status?: string } = {}) => apiFetchPage<AdminFeePeriod>("/admin/billing/fee-periods", { query: { ...params } }),

  /** WhatsApp channels of every company, the ones needing attention first. `attention: true` keeps only those. */
  channels: (params: Paging & { status?: string; attention?: boolean; q?: string } = {}) =>
    apiFetchPage<AdminChannel>("/admin/channels", { query: { ...params, attention: params.attention ? "true" : undefined } }),

  /** AI usage per company for `month` (YYYY-MM, default the current one); `total` is the number of companies (`X-Total-Count`). */
  async aiUsage(params: Paging & { month?: string } = {}): Promise<AdminAiUsage & { total: number | null }> {
    const { data, headers } = await apiFetchMeta<AdminAiUsage>("/admin/ai-usage", { query: { ...params } });
    return { ...data, total: parseTotalCount(headers.get("x-total-count")) };
  },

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

  /** Every subscription plan, archived included (not paginated: there are only a handful). */
  plans: () => apiFetchPage<AdminPlan>("/admin/billing/plans"),

  plan: (planId: string) => apiFetch<AdminPlan>(`/admin/billing/plans/${planId}`),

  /** Creates the Stripe product/price too; a retry with the same `Idempotency-Key` returns the plan it already made. */
  createPlan: (input: CreatePlanInput, idempotencyKey: string) =>
    apiFetch<AdminPlan>("/admin/billing/plans", { method: "POST", body: input, headers: { "Idempotency-Key": idempotencyKey } }),

  updatePlan: (planId: string, input: UpdatePlanInput) => apiFetch<AdminPlan>(`/admin/billing/plans/${planId}`, { method: "PATCH", body: input }),

  /** New Stripe price; current subscribers keep the one they have. */
  changePlanPrice: (planId: string, monthlyPriceCents: number) =>
    apiFetch<AdminPlanPriceChange>(`/admin/billing/plans/${planId}/price`, { method: "POST", body: { monthlyPriceCents } }),

  archivePlan: (planId: string) => apiFetch<AdminPlan>(`/admin/billing/plans/${planId}/archive`, { method: "POST" }),

  unarchivePlan: (planId: string) => apiFetch<AdminPlan>(`/admin/billing/plans/${planId}/unarchive`, { method: "POST" }),

  /** The tenant's active plan grant (plan given without Stripe) and the grant history, newest first. */
  planGrants: (tenantId: string) => apiFetch<AdminTenantPlanGrants>(`/admin/tenants/${tenantId}/plan-grant`),

  /** Replaces the tenant's current grant. The Stripe subscription, if any, is not touched. */
  grantPlan: (tenantId: string, input: GrantPlanInput) => apiFetch<AdminPlanGrant>(`/admin/tenants/${tenantId}/plan-grant`, { method: "POST", body: input }),

  /** Ends the active grant now: the tenant goes back to its subscription's plan or the default plan. */
  revokePlanGrant: (tenantId: string) => apiFetch<AdminPlanGrant>(`/admin/tenants/${tenantId}/plan-grant/revoke`, { method: "POST" }),
  announcements: (params: Paging & { status?: string } = {}) => apiFetchPage<AdminAnnouncement>("/admin/announcements", { query: { ...params } }),

  /** For a draft, `audienceSize` is who would receive it right now. */
  announcement: (announcementId: string) => apiFetch<AdminAnnouncementDetail>(`/admin/announcements/${announcementId}`),

  /** A retry with the same `Idempotency-Key` returns the draft it already made. */
  createAnnouncement: (input: CreateAnnouncementInput, idempotencyKey: string) =>
    apiFetch<AdminAnnouncement>("/admin/announcements", { method: "POST", body: input, headers: { "Idempotency-Key": idempotencyKey } }),

  updateAnnouncement: (announcementId: string, input: UpdateAnnouncementInput) =>
    apiFetch<AdminAnnouncement>(`/admin/announcements/${announcementId}`, { method: "PATCH", body: input }),

  /** Renders the e-mail; sends nothing. */
  previewAnnouncement: (announcementId: string) => apiFetch<AdminAnnouncementPreview>(`/admin/announcements/${announcementId}/preview`, { method: "POST" }),

  /** Sends it (subject `[TESTE] `) only to the signed-in admin's own e-mail. */
  testAnnouncement: (announcementId: string) => apiFetch<{ sentTo: string }>(`/admin/announcements/${announcementId}/test`, { method: "POST" }),

  /**
   * Starts sending in the background. `expectedRecipients` is the number of e-mails the admin confirmed (409 when the
   * audience changed); a second call changes nothing and answers with `Idempotent-Replayed: true`.
   */
  async sendAnnouncement(announcementId: string, expectedRecipients: number): Promise<{ announcement: AdminAnnouncement; replayed: boolean }> {
    const { data, headers } = await apiFetchMeta<AdminAnnouncement>(`/admin/announcements/${announcementId}/send`, { method: "POST", body: { expectedRecipients } });
    return { announcement: data, replayed: headers.get("idempotent-replayed") === "true" };
  },
  /** Platform health: status with reasons, integrations (last success / last error), versions, migrations. Never makes a paid call. */
  health: () => apiFetch<AdminHealth>("/admin/health"),

  /** Live check of one integration (`llm` makes a tiny paid call); the API allows one per minute per integration. */
  checkIntegration: (integration: "llm" | "evolution") => apiFetch<AdminIntegrationCheck>(`/admin/health/check/${integration}`, { method: "POST" }),
};
