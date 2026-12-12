"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withAdmin } from "@/lib/actions/admin-action";
import { admin } from "@/lib/api/admin";
import { hasLiveCheck, integrationLabel } from "@/lib/domain/admin-health";

/**
 * Live check of one integration (the LLM one is a tiny paid call). The API allows one per minute per integration and
 * records the outcome as the integration's last success / last error, so the page is refreshed either way.
 */
export async function checkIntegrationAction(integration: string): Promise<ActionResult> {
  if (!hasLiveCheck(integration)) return fail("Esta integração não tem verificação ao vivo.");

  const outcome = await withAdmin(
    async () => {
      const result = await admin.checkIntegration(integration);
      revalidatePath("/admin/health");
      revalidatePath("/admin");
      return ok({ result });
    },
    { rateLimited: "Esta integração foi verificada há pouco." },
  );
  if (!outcome.ok) return outcome;
  const label = integrationLabel(integration);
  if (!outcome.result.ok) return fail(`${label}: a verificação falhou.`, { detail: outcome.result.detail });
  return ok({ message: `${label}: funcionando (${outcome.result.latencyMs} ms).` });
}
