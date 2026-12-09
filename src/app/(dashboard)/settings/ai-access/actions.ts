"use server";

import { revalidatePath } from "next/cache";
import { ok, fail, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { aiAccess } from "@/lib/api/ai-access";
import { aiAccessErrorMessage, aiAccessSuccessMessage } from "@/lib/domain/ai-access";
import { setAiAccessSchema } from "@/lib/schemas/ai-access";

/**
 * The owner's switch (`ai_access:manage`; the API enforces it). The result is the state the server saved, never the
 * state the browser asked for.
 */
export async function setAiAccessAction(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const parsed = setAiAccessSchema.safeParse({ enabled });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Valor inválido.");
  const wanted = parsed.data.enabled;

  const result = await withTenant(
    "ai_access:manage",
    async ({ tenantId }) => {
      const saved = await aiAccess.set(tenantId, wanted);
      revalidatePath("/settings/ai-access");
      revalidatePath("/settings/connect-ai");
      revalidatePath("/", "layout");
      return ok({ enabled: saved.enabled, message: aiAccessSuccessMessage(saved.enabled) });
    },
    { conflict: aiAccessErrorMessage("conflict", wanted) ?? undefined },
  );
  if (result.ok) return result;
  return { ...result, error: aiAccessErrorMessage(result.code, wanted) ?? result.error };
}
