import { headers } from "next/headers";
import { AppShell } from "@/components/layout/app-shell";
import { SuspendedBanner, SuspendedScreen } from "@/components/layout/suspended";
import { getAiAccess } from "@/lib/api/ai-access-cache";
import type { DashboardSummary } from "@/lib/api/types";
import { getDashboardSummary } from "@/lib/api/summary";
import { isPlatformAdmin } from "@/lib/auth/admin";
import { getSession } from "@/lib/auth/session";
import { showsConnectEntry } from "@/lib/domain/ai-access";
import { isAllowedWhenSuspended, isTenantSuspended, suspensionInfo, type SuspensionInfo } from "@/lib/domain/suspension";

// Everything under this group needs a company: getSession() redirects to /onboarding when the user has none.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  // Sidebar counters come from the same cached summary call the home page uses; they must never break the page.
  // The only failure that matters is 403 `tenant_suspended`: the platform closed this company.
  let summary: DashboardSummary | null = null;
  let suspension: SuspensionInfo | null = null;
  // "Conectar IA" only shows while AI access is on; the state is owner-only, and a failure here just hides the entry
  const aiAccess = session.can("ai_access:manage") ? getAiAccess(session.tenant.tenantId).catch(() => null) : Promise.resolve(null);
  const [summaryResult, platformAdmin, ai] = await Promise.all([
    getDashboardSummary(session.tenant.tenantId).then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    ),
    isPlatformAdmin(session.user.id),
    aiAccess,
  ]);
  if ("value" in summaryResult) summary = summaryResult.value;
  else if (isTenantSuspended(summaryResult.error)) suspension = suspensionInfo(summaryResult.error);

  const pathname = (await headers()).get("x-pathname");
  const blocked = suspension !== null && !isAllowedWhenSuspended(pathname);

  return (
    <AppShell
      role={session.role}
      tenants={session.tenants}
      activeTenantId={session.tenant.tenantId}
      platformAdmin={platformAdmin}
      badges={summary ? { pendingOrderRequests: summary.pendingOrderRequests, conversationsWithStaff: summary.conversationsWithStaff } : undefined}
      flags={{ aiConnect: showsConnectEntry(ai) }}
    >
      {suspension && !blocked ? <SuspendedBanner reason={suspension.reason} suspendedAt={suspension.suspendedAt} /> : null}
      {blocked ? (
        <SuspendedScreen tenantName={session.tenant.tenantName} reason={suspension?.reason} suspendedAt={suspension?.suspendedAt} canManageBilling={session.can("billing:manage")} />
      ) : (
        children
      )}
    </AppShell>
  );
}
