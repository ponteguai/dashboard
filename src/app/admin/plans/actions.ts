"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mergeFailures, parseForm } from "@/lib/actions/form";
import { fail, ok, type ActionFailure, type ActionResult } from "@/lib/actions/result";
import { withAdmin } from "@/lib/actions/admin-action";
import { admin } from "@/lib/api/admin";
import type { AdminPlanPriceChange } from "@/lib/api/types";
import { explainPlanFailure } from "@/lib/domain/plans";
import { createPlanFormSchema, monthlyPriceSchema, planLimitsFormSchema, updatePlanFormSchema } from "@/lib/schemas/admin-plans";

const idSchema = z.guid();

function refresh(planId: string) {
  revalidatePath("/admin/plans");
  revalidatePath(`/admin/plans/${planId}`);
}

function explained<R extends { ok: true }>(result: R | ActionFailure): R | ActionFailure {
  return result.ok ? result : explainPlanFailure(result);
}

/** Creates a paid plan (and its Stripe product/price). The form's Idempotency-Key makes a retry return the same plan. */
export async function createPlanAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const fields = parseForm(createPlanFormSchema, formData);
  const limits = parseForm(planLimitsFormSchema, formData);
  if (!fields.success || !limits.success) return mergeFailures(...(fields.success ? [] : [fields.failure]), ...(limits.success ? [] : [limits.failure]));
  const { idempotencyKey, plan: input } = fields.data;

  return explained(
    await withAdmin(async () => {
      const plan = await admin.createPlan({ ...input, limits: limits.data }, idempotencyKey);
      refresh(plan.id);
      return ok({ message: "Plano criado.", redirectTo: `/admin/plans/${plan.id}` });
    }),
  );
}

/** Saves every editable field; fee changes apply from each subscriber's next renewal invoice. */
export async function updatePlanAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const fields = parseForm(updatePlanFormSchema, formData);
  const limits = parseForm(planLimitsFormSchema, formData);
  if (!fields.success || !limits.success) return mergeFailures(...(fields.success ? [] : [fields.failure]), ...(limits.success ? [] : [limits.failure]));
  const { planId, patch } = fields.data;

  return explained(
    await withAdmin(async () => {
      await admin.updatePlan(planId, { ...patch, limits: limits.data });
      refresh(planId);
      return ok({ message: "Plano salvo." });
    }),
  );
}

/** New Stripe price for new subscribers; current subscribers keep the price they have. */
export async function changePlanPriceAction(planId: string, monthlyPriceCents: number): Promise<ActionResult<Omit<AdminPlanPriceChange, "plan">>> {
  const id = idSchema.safeParse(planId);
  if (!id.success) return fail("Plano inválido.");
  const price = monthlyPriceSchema.safeParse(monthlyPriceCents);
  if (!price.success) {
    const message = price.error.issues[0]?.message ?? "Preço mensal inválido.";
    return fail(message, { fieldErrors: { monthlyPriceCents: message } });
  }

  return explained(
    await withAdmin(async () => {
      const { subscribersOnRetiredPrices, portalSync } = await admin.changePlanPrice(id.data, price.data);
      refresh(id.data);
      return ok({ message: "Preço alterado.", subscribersOnRetiredPrices, portalSync });
    }),
  );
}

/** Archived plans cannot be chosen by new subscribers but keep serving the current ones. */
export async function setPlanArchivedAction(planId: string, archived: boolean): Promise<ActionResult> {
  const id = idSchema.safeParse(planId);
  if (!id.success) return fail("Plano inválido.");

  return explained(
    await withAdmin(async () => {
      if (archived) await admin.archivePlan(id.data);
      else await admin.unarchivePlan(id.data);
      refresh(id.data);
      return ok({ message: archived ? "Plano arquivado." : "Plano reativado." });
    }),
  );
}
