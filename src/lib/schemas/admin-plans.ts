import { z } from "zod";
import type { PlanLimits } from "@/lib/api/types";
import { IDEMPOTENCY_KEY_RE } from "@/lib/domain/idempotency";
import {
  limitFieldName,
  parseFeePercent,
  parseLimitInput,
  PLAN_DESCRIPTION_MAX,
  PLAN_KEY_RE,
  PLAN_LIMIT_FIELDS,
  PLAN_NAME_MAX,
  PLAN_PRICE_MAX_CENTS,
  PLAN_PRICE_MIN_CENTS,
  PLAN_SORT_ORDER_MAX,
  PLAN_SORT_ORDER_MIN,
  PLAN_TRIAL_DAYS_MAX,
  STRIPE_PRICE_ID_RE,
  unlimitedFieldName,
} from "@/lib/domain/plans";
import { formatBRL } from "@/lib/format/money";
import { clearableText, optionalCentsField, optionalPattern, optionalText, requiredText, uuidField } from "./common";

/** Fee typed in percent (`2`, `1,5`) -> basis points. */
const feeField = z.string({ error: "Taxa: campo obrigatório." }).transform((value, ctx) => {
  const bps = parseFeePercent(value);
  if (bps === null) {
    ctx.addIssue({ code: "custom", message: "Taxa: informe um percentual de 0 a 100 (ex.: 2 ou 1,5)." });
    return z.NEVER;
  }
  return bps;
});

/** Whole number in a range: absent -> `undefined` (field not on the form), blank -> 0. */
const intField = (label: string, min: number, max: number) =>
  z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined) return undefined;
      const text = value.trim();
      if (text === "") return 0;
      if (!/^-?\d+$/.test(text) || Number(text) < min || Number(text) > max) {
        ctx.addIssue({ code: "custom", message: `${label}: use um número inteiro de ${min} a ${max}.` });
        return z.NEVER;
      }
      return Number(text);
    });

const priceRangeMessage = `Preço mensal: use de ${formatBRL(PLAN_PRICE_MIN_CENTS)} a ${formatBRL(PLAN_PRICE_MAX_CENTS)}.`;

/** Monthly price in centavos (the API's range). */
export const monthlyPriceSchema = z
  .number({ error: "Preço mensal: informe o valor." })
  .int("Preço mensal: informe um valor válido.")
  .min(PLAN_PRICE_MIN_CENTS, priceRangeMessage)
  .max(PLAN_PRICE_MAX_CENTS, priceRangeMessage);

const planFields = {
  name: requiredText("Nome", PLAN_NAME_MAX),
  feePercent: feeField,
  trialDays: intField("Dias de teste", 0, PLAN_TRIAL_DAYS_MAX),
  sortOrder: intField("Ordem", PLAN_SORT_ORDER_MIN, PLAN_SORT_ORDER_MAX),
};

/**
 * The five limits of the plan form (`limit_<key>` + the `unlimited_<key>` checkbox), validated separately from the other
 * fields so every bad limit is reported at once. Every key is always produced: the API refuses a partial set.
 */
export const planLimitsFormSchema = z.record(z.string(), z.string()).transform((values, ctx) => {
  const limits: Partial<PlanLimits> = {};
  for (const { key, label } of PLAN_LIMIT_FIELDS) {
    const parsed = parseLimitInput(values[limitFieldName(key)], values[unlimitedFieldName(key)] === "on");
    if (parsed.ok) limits[key] = parsed.value;
    else ctx.addIssue({ code: "custom", path: [limitFieldName(key)], message: `${label}: ${parsed.message}` });
  }
  return limits as PlanLimits;
});

export const createPlanFormSchema = z
  .object({
    idempotencyKey: z.string({ error: "Recarregue a página e tente de novo." }).regex(IDEMPOTENCY_KEY_RE, "Recarregue a página e tente de novo."),
    key: z
      .string({ error: "Chave: campo obrigatório." })
      .trim()
      .regex(PLAN_KEY_RE, "Chave: use de 2 a 31 caracteres entre letras minúsculas, números, _ e -, começando por letra ou número."),
    description: optionalText("Descrição", PLAN_DESCRIPTION_MAX),
    priceSource: z.enum(["new", "existing"], { error: "Escolha como definir o preço." }),
    monthlyPriceCents: optionalCentsField("Preço mensal"),
    stripePriceId: optionalPattern("ID do preço no Stripe", STRIPE_PRICE_ID_RE, "ID do preço no Stripe: use o formato price_...", 255),
    ...planFields,
  })
  .superRefine((value, ctx) => {
    if (value.priceSource === "existing") {
      if (!value.stripePriceId) ctx.addIssue({ code: "custom", path: ["stripePriceId"], message: "ID do preço no Stripe: campo obrigatório." });
      return;
    }
    if (value.monthlyPriceCents === null) ctx.addIssue({ code: "custom", path: ["monthlyPriceCents"], message: "Preço mensal: informe o valor." });
    else if (!monthlyPriceSchema.safeParse(value.monthlyPriceCents).success) ctx.addIssue({ code: "custom", path: ["monthlyPriceCents"], message: priceRangeMessage });
  })
  .transform(({ priceSource, monthlyPriceCents, stripePriceId, feePercent, idempotencyKey, ...rest }) => ({
    idempotencyKey,
    plan: {
      ...rest,
      feeBps: feePercent,
      ...(priceSource === "existing" ? { stripePriceId: stripePriceId! } : { monthlyPriceCents: monthlyPriceCents! }),
    },
  }));

/** Edit form: every editable field is sent (the key never changes; the default plan has no trial field). */
export const updatePlanFormSchema = z
  .object({
    planId: uuidField("Plano"),
    description: clearableText("Descrição", PLAN_DESCRIPTION_MAX),
    ...planFields,
  })
  .transform(({ planId, feePercent, trialDays, ...rest }) => ({ planId, patch: { ...rest, feeBps: feePercent, ...(trialDays === undefined ? {} : { trialDays }) } }));
