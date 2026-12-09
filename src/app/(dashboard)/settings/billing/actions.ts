"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, fail, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { ApiError } from "@/lib/api/errors";
import { billing } from "@/lib/api/billing";
import { isSafeRedirectUrl } from "@/lib/domain/billing";

const allowLocalHttp = () => process.env.NODE_ENV !== "production";

function assertSafe(url: string) {
  // Reported as a provider failure: the URL comes from Stripe through the API
  if (!isSafeRedirectUrl(url, allowLocalHttp())) throw new ApiError(502, "gateway_error", "Unsafe redirect URL");
}

/** Stripe Checkout for a tenant without an active subscription. The client then navigates to `url`. */
export async function startCheckoutAction(planKey: string): Promise<ActionResult<{ url: string }>> {
  const key = z.string().trim().min(1).max(60).safeParse(planKey);
  if (!key.success) return fail("Plano inválido.");

  return withTenant("billing:manage", async ({ tenantId }) => {
    const { url } = await billing.checkout(tenantId, key.data);
    assertSafe(url);
    return ok({ url });
  });
}

export async function openPortalAction(): Promise<ActionResult<{ url: string }>> {
  return withTenant("billing:manage", async ({ tenantId }) => {
    const { url } = await billing.portal(tenantId);
    assertSafe(url);
    return ok({ url });
  });
}

export async function refreshBillingAction(): Promise<ActionResult> {
  revalidatePath("/settings/billing");
  revalidatePath("/", "layout");
  return ok();
}
