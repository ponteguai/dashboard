import type { AdminPlan, AdminPlanPrice, PlanLimits } from "@/lib/api/types";
import type { ActionFailure } from "@/lib/actions/result";
import type { Tone } from "./status";

/** Same rules as the API (`billing/domain/plans.ts`). */
export const PLAN_KEY_RE = /^[a-z0-9][a-z0-9_-]{1,30}$/;
export const STRIPE_PRICE_ID_RE = /^price_[A-Za-z0-9_]+$/;
export const PLAN_NAME_MAX = 60;
export const PLAN_DESCRIPTION_MAX = 300;
export const PLAN_LIMIT_MAX = 1_000_000;
export const PLAN_TRIAL_DAYS_MAX = 90;
export const PLAN_SORT_ORDER_MIN = -1000;
export const PLAN_SORT_ORDER_MAX = 1000;
export const PLAN_FEE_BPS_MAX = 10_000;
export const PLAN_PRICE_MIN_CENTS = 100;
export const PLAN_PRICE_MAX_CENTS = 100_000_000;

/** The six limits, in display order, with the form labels and the short ones of the list. */
export const PLAN_LIMIT_FIELDS: ReadonlyArray<{ key: keyof PlanLimits; label: string; short: string; hint?: string }> = [
  { key: "stores", label: "Lojas", short: "Lojas" },
  { key: "members", label: "Membros da equipe", short: "Membros", hint: "Convites pendentes ocupam uma vaga." },
  { key: "channels", label: "Números de WhatsApp", short: "WhatsApp" },
  { key: "agents", label: "Agentes de IA", short: "Agentes" },
  { key: "aiRepliesPerMonth", label: "Respostas da IA por mês", short: "Respostas IA/mês", hint: "Mensagens enviadas pelos agentes no mês; no limite, a conversa passa para a equipe." },
  { key: "designRunsPerMonth", label: "Gerações de design com IA por mês", short: "Designs IA/mês", hint: "Só contam as gerações concluídas." },
];

/** Form field names of a limit: the number and its "Ilimitado" checkbox. */
export const limitFieldName = (key: keyof PlanLimits) => `limit_${key}`;
export const unlimitedFieldName = (key: keyof PlanLimits) => `unlimited_${key}`;

/**
 * What the admin typed as the fee, in percent (`2`, `1,5`, `0.25`, `2%`), to basis points. Up to 4 decimals, rounded to
 * the nearest basis point; null when blank, invalid or outside 0-100%.
 */
export function parseFeePercent(input: string): number | null {
  const text = input.replace(/%/g, "").replace(/\s+/g, "").replace(",", ".");
  const match = /^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(text);
  if (!match) return null;
  const bps = Number(match[1]) * 100 + Math.round(Number((match[2] ?? "").padEnd(4, "0")) / 100);
  return bps <= PLAN_FEE_BPS_MAX ? bps : null;
}

/** Basis points to the text of the fee input (`150` -> `1,5`). */
export function feeBpsToPercentInput(feeBps: number): string {
  return String(feeBps / 100).replace(".", ",");
}

export type LimitInput = { ok: true; value: number | null } | { ok: false; message: string };

/** One limit of the form: "Ilimitado" checked -> null; otherwise a whole number 0-1.000.000 is required. */
export function parseLimitInput(raw: string | undefined, unlimited: boolean): LimitInput {
  if (unlimited) return { ok: true, value: null };
  const text = (raw ?? "").replace(/\s+/g, "");
  if (text === "") return { ok: false, message: "informe um número ou marque «Ilimitado»." };
  const digits = /^\d{1,3}(\.\d{3})+$/.test(text) ? text.replace(/\./g, "") : text;
  if (!/^\d+$/.test(digits) || Number(digits) > PLAN_LIMIT_MAX) return { ok: false, message: `use um número inteiro de 0 a ${PLAN_LIMIT_MAX.toLocaleString("pt-BR")}.` };
  return { ok: true, value: Number(digits) };
}

/** `null` -> `ilimitado`, otherwise the number in pt-BR (`1.000`). */
export function limitText(limit: number | null): string {
  return limit === null ? "ilimitado" : limit.toLocaleString("pt-BR");
}

export function currentPriceOf(plan: Pick<AdminPlan, "prices">): AdminPlanPrice | null {
  return plan.prices.find((price) => price.status === "current") ?? null;
}

/** List order: `sortOrder`, then name. */
export function sortPlans<T extends Pick<AdminPlan, "sortOrder" | "name">>(plans: readonly T[]): T[] {
  return [...plans].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "pt-BR"));
}

export function planStatusMeta(plan: Pick<AdminPlan, "isDefault" | "status">): { label: string; tone: Tone } {
  if (plan.isDefault) return { label: "Padrão", tone: "info" };
  return plan.status === "archived" ? { label: "Arquivado", tone: "neutral" } : { label: "Ativo", tone: "success" };
}

export const STRIPE_NOT_CONFIGURED = "O Stripe não está configurado: só o plano padrão pode ser editado.";

/** API messages of the plan routes in pt-BR, with the form field they belong to. First match wins. */
const PLAN_MESSAGES: Array<[RegExp, (match: RegExpExecArray) => string, string?]> = [
  [/a plan with the key "?[^"]*"? already exists/i, () => "Já existe um plano com essa chave.", "key"],
  [/that Stripe price already belongs to the plan "([^"]*)"/i, (m) => `Esse preço do Stripe já pertence ao plano “${m[1]}”.`, "stripePriceId"],
  [/Stripe has no price/i, () => "O Stripe não tem um preço com esse ID.", "stripePriceId"],
  [/Stripe price \S+ (cannot be used|has no product)/i, () => "Esse preço do Stripe não pode ser usado: ele precisa estar ativo, ser mensal, em BRL e com valor fixo.", "stripePriceId"],
  [/that is already the current price/i, () => "Esse já é o preço atual do plano.", "monthlyPriceCents"],
  [/plan changed while the price was being created/i, () => "O plano mudou enquanto o preço era criado. Atualize a página e tente de novo."],
  [/the plan is already archived/i, () => "Este plano já está arquivado."],
  [/the plan is already active/i, () => "Este plano já está ativo."],
  [/the default plan has no trial/i, () => "O plano padrão não tem período de teste.", "trialDays"],
  [/the default plan has no price/i, () => "O plano padrão não tem preço."],
  [/the default plan cannot be archived/i, () => "O plano padrão não pode ser arquivado: ele atende todas as empresas sem assinatura."],
  [/an archived plan has no price to change/i, () => "Reative o plano antes de mudar o preço."],
];

/** Rewrites a failed plan action with a message that says what went wrong (Stripe off, duplicate key, default plan...). */
export function explainPlanFailure(failure: ActionFailure): ActionFailure {
  if (failure.code === "billing_not_configured") return { ...failure, error: STRIPE_NOT_CONFIGURED, detail: undefined };
  const text = failure.detail ?? "";
  for (const [pattern, build, field] of PLAN_MESSAGES) {
    const match = pattern.exec(text);
    if (!match) continue;
    const message = build(match);
    return { ...failure, error: message, detail: undefined, fieldErrors: field ? { ...failure.fieldErrors, [field]: message } : failure.fieldErrors };
  }
  return failure;
}
