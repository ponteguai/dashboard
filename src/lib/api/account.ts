import { apiFetch } from "./client";
import { normalizeSummary } from "./normalize";
import type { DashboardSummary, MeResponse, Tenant } from "./types";

export const account = {
  me: () => apiFetch<MeResponse>("/me"),

  createTenant: (name: string) => apiFetch<Tenant>("/onboarding/tenants", { method: "POST", body: { name } }),

  acceptInvitation: (token: string) =>
    apiFetch<{ tenantId: string; role: MeResponse["tenants"][number]["role"] }>("/invitations/accept", {
      method: "POST",
      body: { token },
    }),
};

export const dashboard = {
  summary: async (tenantId: string) => normalizeSummary(await apiFetch<DashboardSummary>("/dashboard/summary", { tenantId })),
};
