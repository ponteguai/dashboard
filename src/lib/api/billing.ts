import { apiFetch } from "./client";
import type { BillingOverview, FeePeriod } from "./types";

export const billing = {
  overview: (tenantId: string) => apiFetch<BillingOverview>("/billing", { tenantId }),

  fees: (tenantId: string, limit = 50) => apiFetch<FeePeriod[]>("/billing/fees", { tenantId, query: { limit } }),

  /** Stripe Checkout URL. Only for tenants without an active subscription. */
  checkout: (tenantId: string, planKey: string) => apiFetch<{ url: string }>("/billing/checkout", { method: "POST", tenantId, body: { planKey } }),

  /** Stripe Billing Portal URL (card, plan change, cancellation). */
  portal: (tenantId: string) => apiFetch<{ url: string }>("/billing/portal", { method: "POST", tenantId }),
};
