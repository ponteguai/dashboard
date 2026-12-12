import type { ActionFailure } from "@/lib/actions/result";
import type { AdminPlan, PlanGrantStatus, PlanSource } from "@/lib/api/types";
import { formatDate } from "@/lib/format/date";
import type { StatusMeta } from "./status";

export const PLAN_GRANT_REASON_MIN = 3;
export const PLAN_GRANT_REASON_MAX = 500;
/** The API accepts an expiry at most 5 years ahead. */
export const PLAN_GRANT_MAX_YEARS = 5;

export const PLAN_SOURCE: Record<PlanSource, StatusMeta> = {
  grant: { label: "Concedido", tone: "info" },
  subscription: { label: "Assinatura", tone: "success" },
  default: { label: "Padrão", tone: "neutral" },
};

export const planSourceMeta = (source: string): StatusMeta => PLAN_SOURCE[source as PlanSource] ?? { label: source, tone: "neutral" };

export const PLAN_GRANT_STATUS: Record<PlanGrantStatus, StatusMeta> = {
  active: { label: "Ativa", tone: "success" },
  scheduled: { label: "Agendada", tone: "info" },
  expired: { label: "Expirada", tone: "neutral" },
  revoked: { label: "Revogada", tone: "warning" },
};

export const planGrantStatusMeta = (status: string): StatusMeta => PLAN_GRANT_STATUS[status as PlanGrantStatus] ?? { label: status, tone: "neutral" };

/** Plans an admin may grant: active and not the default plan (the API refuses the others). */
export const grantablePlans = (plans: readonly AdminPlan[]): AdminPlan[] => plans.filter((plan) => !plan.isDefault && plan.status === "active");

/** Today's calendar day in Brazil (UTC-3, no daylight saving), `YYYY-MM-DD`. */
export function todayInBrazil(now: Date = new Date()): string {
  return new Date(now.getTime() - 3 * 60 * 60_000).toISOString().slice(0, 10);
}

/** The same calendar day `years` later (29/02 becomes 28/02). */
export function addYears(day: string, years: number): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(year + years, month - 1, date));
  if (target.getUTCMonth() !== month - 1) target.setUTCDate(0);
  return target.toISOString().slice(0, 10);
}

/** A chosen day (`YYYY-MM-DD`) -> its last second in Brazil, the instant the grant ends. */
export const grantExpiryFromDay = (day: string): string => `${day}T23:59:59-03:00`;

/** "até 31/12/2026" or "sem data de término". */
export const grantUntilText = (expiresAt: string | null | undefined): string => (expiresAt ? `até ${formatDate(expiresAt)}` : "sem data de término");

/** What the tenant's owner reads on the billing page. */
export const grantedPlanText = (expiresAt: string | null | undefined): string =>
  expiresAt ? `Plano concedido pela plataforma até ${formatDate(expiresAt)}` : "Plano concedido pela plataforma, sem data de término";

const GRANT_MESSAGES: Array<[RegExp, string, string | null]> = [
  [/unknown plan/i, "Plano não encontrado. Recarregue a página e escolha outro.", "planKey"],
  [/default plan cannot be granted/i, "O plano padrão não pode ser concedido: para voltar a ele, revogue a concessão.", "planKey"],
  [/archived plans cannot be granted/i, "Planos arquivados não podem ser concedidos.", "planKey"],
  [/must be in the future/i, "A data de término precisa ser futura.", "expiresOn"],
  [/within 5 years/i, `A data de término pode ser no máximo daqui a ${PLAN_GRANT_MAX_YEARS} anos.`, "expiresOn"],
  [/reason must have/i, `Informe o motivo (de ${PLAN_GRANT_REASON_MIN} a ${PLAN_GRANT_REASON_MAX} caracteres).`, "reason"],
];

/** The API's validation messages (English) for a grant, in pt-BR and next to the field they concern. */
export function explainGrantFailure(failure: ActionFailure): ActionFailure {
  const text = failure.detail ?? "";
  for (const [pattern, message, field] of GRANT_MESSAGES) {
    if (!pattern.test(text)) continue;
    return { ...failure, error: message, detail: undefined, fieldErrors: field ? { ...failure.fieldErrors, [field]: message } : failure.fieldErrors };
  }
  return failure;
}
