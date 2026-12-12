import { z } from "zod";
import { addYears, grantExpiryFromDay, PLAN_GRANT_MAX_YEARS, PLAN_GRANT_REASON_MAX, PLAN_GRANT_REASON_MIN, todayInBrazil } from "@/lib/domain/plan-grants";
import type { GrantPlanInput } from "@/lib/api/types";
import { dateField, requiredText, uuidField } from "./common";

/**
 * "Plano concedido" form. `expiresOn` is a calendar day (blank = no end): the grant lasts until the end of that day in
 * Brazil. `now` is injectable so the "future day" rule can be tested.
 */
export const grantPlanFormSchema = (now: Date = new Date()) =>
  z
    .object({
      tenantId: uuidField("Empresa"),
      planKey: requiredText("Plano", 40),
      reason: requiredText("Motivo", PLAN_GRANT_REASON_MAX, PLAN_GRANT_REASON_MIN),
      expiresOn: dateField("Válido até"),
    })
    .superRefine((form, ctx) => {
      if (!form.expiresOn) return;
      const today = todayInBrazil(now);
      if (form.expiresOn < today) ctx.addIssue({ code: "custom", path: ["expiresOn"], message: "Válido até: escolha hoje ou uma data futura." });
      else if (form.expiresOn > addYears(today, PLAN_GRANT_MAX_YEARS)) ctx.addIssue({ code: "custom", path: ["expiresOn"], message: `Válido até: no máximo daqui a ${PLAN_GRANT_MAX_YEARS} anos.` });
    })
    .transform(({ tenantId, planKey, reason, expiresOn }): { tenantId: string; input: GrantPlanInput } => ({
      tenantId,
      input: { planKey, reason: reason.replace(/\s+/g, " "), ...(expiresOn ? { expiresAt: grantExpiryFromDay(expiresOn) } : {}) },
    }));
