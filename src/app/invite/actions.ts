"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { account } from "@/lib/api/account";
import { parseForm } from "@/lib/actions/form";
import { ok, type ActionResult } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/run";
import { setTenantCookie } from "@/lib/auth/tenant-cookie";

const schema = z.object({ token: z.string({ error: "Convite inválido." }).trim().min(20, "Convite inválido.").max(200, "Convite inválido.") });

/** Accepts the invitation and makes the invited company the active one. */
export async function acceptInvitationAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(schema, formData);
  if (!parsed.success) return { ...parsed.failure, error: "Convite inválido, expirado ou já utilizado." };

  return runAction(async () => {
    const { tenantId } = await account.acceptInvitation(parsed.data.token);
    await setTenantCookie(tenantId);
    revalidatePath("/", "layout");
    return ok({ message: "Convite aceito! Bem-vindo à equipe.", redirectTo: "/" });
  });
}
