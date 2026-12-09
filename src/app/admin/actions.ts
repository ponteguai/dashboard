"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withAdmin } from "@/lib/actions/admin-action";
import { admin } from "@/lib/api/admin";
import { checkSuspensionReason } from "@/lib/domain/admin";

const idSchema = z.guid();

function refreshTenant(tenantId: string) {
  revalidatePath(`/admin/tenants/${tenantId}`);
  revalidatePath("/admin/tenants");
  revalidatePath("/admin");
}

/**
 * Suspends or reinstates a company. A reason (3-500 characters) is required and goes into the audit log. Re-checks the
 * admin gate on the server; the dialog's confirmation is only a UX guard.
 */
export async function setTenantSuspensionAction(tenantId: string, suspend: boolean, reason: string): Promise<ActionResult<{ status: "active" | "suspended" }>> {
  const id = idSchema.safeParse(tenantId);
  if (!id.success) return fail("Empresa inválida.");
  const checked = checkSuspensionReason(reason);
  if (!checked.ok) return fail(checked.message, { fieldErrors: { reason: checked.message } });

  return withAdmin(
    async () => {
      const result = suspend ? await admin.suspend(id.data, checked.reason) : await admin.unsuspend(id.data, checked.reason);
      refreshTenant(id.data);
      return ok({ message: suspend ? "Empresa suspensa. O painel e as lojas dela saíram do ar." : "Suspensão removida. A empresa voltou a funcionar.", status: result.status });
    },
    { conflict: suspend ? "Esta empresa já está suspensa." : "Esta empresa não está suspensa." },
  );
}

/** Puts a dead/failed AI job back in the queue. */
export async function retryAiJobAction(jobId: string): Promise<ActionResult> {
  const id = idSchema.safeParse(jobId);
  if (!id.success) return fail("Tarefa inválida.");

  return withAdmin(
    async () => {
      await admin.retryAiJob(id.data);
      revalidatePath("/admin/ai-jobs");
      revalidatePath("/admin");
      return ok({ message: "Tarefa reenfileirada." });
    },
    { conflict: "A conversa já tem uma tarefa na fila: aguarde ela terminar." },
  );
}
