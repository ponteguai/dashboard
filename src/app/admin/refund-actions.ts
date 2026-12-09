"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withAdmin } from "@/lib/actions/admin-action";
import { admin } from "@/lib/api/admin";
import type { AdminResolvedRefund, RefundResolution } from "@/lib/api/types";
import { checkResolveNote, resolveResultMessage } from "@/lib/domain/admin";

const idSchema = z.guid();
const outcomeSchema = z.enum(["succeeded", "failed"]);

/**
 * Closes a refund stuck in `pending` after the admin checked the Pagar.me panel by hand: the API reads nothing from the
 * gateway, so what is reported here becomes the truth. The note (3-300 characters) is required and audited. Re-checks
 * the admin gate on the server.
 */
export async function resolveRefundAction(refundId: string, outcome: RefundResolution, note: string): Promise<ActionResult<{ refund: AdminResolvedRefund; replayed: boolean }>> {
  const id = idSchema.safeParse(refundId);
  if (!id.success) return fail("Reembolso inválido.");
  const result = outcomeSchema.safeParse(outcome);
  if (!result.success) return fail("Escolha o resultado do reembolso.");
  const checked = checkResolveNote(note);
  if (!checked.ok) return fail(checked.message, { fieldErrors: { note: checked.message } });

  return withAdmin(
    async () => {
      const { refund, replayed } = await admin.resolveRefund(id.data, { outcome: result.data, note: checked.note });
      revalidatePath("/admin/refunds");
      revalidatePath(`/admin/tenants/${refund.tenantId}`);
      return ok({ message: resolveResultMessage(result.data, replayed, refund.amountCents), refund, replayed });
    },
    { conflict: "Este reembolso já foi finalizado de outra forma (concluído ou não realizado) e um reembolso finalizado nunca é alterado. Atualize a página para ver o estado atual." },
  );
}
