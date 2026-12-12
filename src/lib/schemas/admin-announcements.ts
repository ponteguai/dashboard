import { z } from "zod";
import type { CreateAnnouncementInput } from "@/lib/api/types";
import {
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_MAX_PLANS,
  ANNOUNCEMENT_MAX_TENANTS,
  ANNOUNCEMENT_SUBJECT_MAX,
  ANNOUNCEMENT_SUBJECT_MIN,
  splitList,
} from "@/lib/domain/announcements";
import { IDEMPOTENCY_KEY_RE } from "@/lib/domain/idempotency";
import { PLAN_KEY_RE } from "@/lib/domain/plans";
import { checkbox, requiredText, uuidField } from "./common";

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Hidden input with comma-separated values -> list. */
const listField = z
  .string()
  .optional()
  .transform((value) => splitList(value));

const fields = {
  subject: requiredText("Assunto", ANNOUNCEMENT_SUBJECT_MAX, ANNOUNCEMENT_SUBJECT_MIN),
  body: requiredText("Mensagem", ANNOUNCEMENT_BODY_MAX),
  audience: z.enum(["all_active", "plan", "tenants"], { error: "Escolha quem recebe." }),
  planKeys: listField,
  tenantIds: listField,
  recipientRoles: z.enum(["owners", "owners_admins"], { error: "Escolha quem recebe em cada empresa." }),
  includeSuspended: checkbox,
};

type Fields = z.output<z.ZodObject<typeof fields>>;

function checkAudience(value: Fields, ctx: z.RefinementCtx) {
  if (value.audience === "plan") {
    if (value.planKeys.length === 0) ctx.addIssue({ code: "custom", path: ["planKeys"], message: "Escolha pelo menos um plano." });
    else if (value.planKeys.length > ANNOUNCEMENT_MAX_PLANS || value.planKeys.some((key) => !PLAN_KEY_RE.test(key)))
      ctx.addIssue({ code: "custom", path: ["planKeys"], message: "Planos inválidos: atualize a página e escolha de novo." });
  }
  if (value.audience === "tenants") {
    if (value.tenantIds.length === 0) ctx.addIssue({ code: "custom", path: ["tenantIds"], message: "Escolha pelo menos uma empresa." });
    else if (value.tenantIds.length > ANNOUNCEMENT_MAX_TENANTS) ctx.addIssue({ code: "custom", path: ["tenantIds"], message: `Escolha no máximo ${ANNOUNCEMENT_MAX_TENANTS} empresas.` });
    else if (value.tenantIds.some((id) => !GUID_RE.test(id))) ctx.addIssue({ code: "custom", path: ["tenantIds"], message: "Empresas inválidas: atualize a página e escolha de novo." });
  }
}

/** The body sent to the API: lists that do not belong to the chosen audience are cleared. */
function toInput({ subject, body, audience, planKeys, tenantIds, recipientRoles, includeSuspended }: Fields): CreateAnnouncementInput {
  return {
    subject,
    body,
    audience,
    planKeys: audience === "plan" ? planKeys : [],
    tenantIds: audience === "tenants" ? tenantIds : [],
    recipientRoles,
    includeSuspended: audience === "all_active" ? false : includeSuspended,
  };
}

/** New draft: the form's Idempotency-Key makes a retried submit return the same draft. */
export const createAnnouncementFormSchema = z
  .object({ idempotencyKey: z.string({ error: "Recarregue a página e tente de novo." }).regex(IDEMPOTENCY_KEY_RE, "Recarregue a página e tente de novo."), ...fields })
  .superRefine(checkAudience)
  .transform((value) => ({ idempotencyKey: value.idempotencyKey, input: toInput(value) }));

/** Edit of a draft: every field is sent. */
export const updateAnnouncementFormSchema = z
  .object({ announcementId: uuidField("Comunicado"), ...fields })
  .superRefine(checkAudience)
  .transform((value) => ({ announcementId: value.announcementId, input: toInput(value) }));