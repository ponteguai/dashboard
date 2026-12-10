import type { BillingOverview, FeePeriod, PlanLimits, PlanUsage, PlanView, SubscriptionStatus } from "@/lib/api/types";
import { formatDate } from "@/lib/format/date";
import type { StatusMeta } from "./status";

/** `150` bps -> `1,5%`. */
export function feePercent(feeBps: number): string {
  return `${(feeBps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

/** floor(revenue * bps / 10000), exact for any safe integer (same rule as the API). */
export function estimateFeeCents(revenueCents: number, feeBps: number): number {
  if (!Number.isSafeInteger(revenueCents) || revenueCents < 0 || !Number.isInteger(feeBps) || feeBps < 0) return 0;
  return Number((BigInt(revenueCents) * BigInt(feeBps)) / 10_000n);
}

export function formatLimit(limit: number | null): string {
  return limit === null ? "Ilimitado" : String(limit);
}

export type UsageLevel = "ok" | "warning" | "full" | "unlimited";

export interface Usage {
  used: number;
  limit: number | null;
  /** 0..100, null when unlimited. */
  percent: number | null;
  level: UsageLevel;
}

/** How much of a plan limit is in use. `warning` from 80%, `full` at or above the limit. */
export function usageOf(used: number, limit: number | null): Usage {
  if (limit === null) return { used, limit, percent: null, level: "unlimited" };
  if (limit <= 0) return { used, limit, percent: 100, level: "full" };
  const percent = Math.min(100, Math.round((used / limit) * 100));
  const level: UsageLevel = used >= limit ? "full" : used / limit >= 0.8 ? "warning" : "ok";
  return { used, limit, percent, level };
}

export function limitOf(limits: PlanLimits, resource: keyof PlanLimits): number | null {
  return limits[resource];
}

export interface PlanResource {
  /** Key in the plan usage (`BillingOverview.usage`, `AdminTenantDetail.usage`). */
  usageKey: keyof PlanUsage;
  /** Key of the matching limit in `PlanLimits`. */
  limitKey: keyof PlanLimits;
  /** Label of the usage meter. */
  label: string;
  /** Label of the limit in the plan cards. */
  planLabel: string;
  /** Counted in the calendar month (resets) instead of the current total. */
  monthly: boolean;
  /** What happens at the limit, shown when it is reached. */
  fullText: string;
  hint?: string;
}

/** Every dimension a plan limits, in display order. */
export const PLAN_RESOURCES: readonly PlanResource[] = [
  { usageKey: "stores", limitKey: "stores", label: "Lojas", planLabel: "Lojas", monthly: false, fullText: "Limite atingido: não é possível criar mais lojas." },
  {
    usageKey: "members",
    limitKey: "members",
    label: "Membros da equipe",
    planLabel: "Membros da equipe",
    monthly: false,
    fullText: "Limite atingido: não é possível convidar mais pessoas.",
    hint: "Inclui convites pendentes, que ocupam uma vaga até serem aceitos ou revogados.",
  },
  { usageKey: "channels", limitKey: "channels", label: "Números de WhatsApp", planLabel: "Números de WhatsApp", monthly: false, fullText: "Limite atingido: não é possível conectar mais números." },
  { usageKey: "agents", limitKey: "agents", label: "Agentes de IA", planLabel: "Agentes de IA", monthly: false, fullText: "Limite atingido: não é possível criar mais agentes." },
  {
    usageKey: "aiReplies",
    limitKey: "aiRepliesPerMonth",
    label: "Respostas da IA no mês",
    planLabel: "Respostas da IA por mês",
    monthly: true,
    fullText: "Limite do mês atingido: novas conversas passam para uma pessoa da equipe até o limite renovar.",
    hint: "Mensagens enviadas pelos agentes de IA no mês corrente.",
  },
  {
    usageKey: "designRuns",
    limitKey: "designRunsPerMonth",
    label: "Gerações de design com IA no mês",
    planLabel: "Gerações de design com IA por mês",
    monthly: true,
    fullText: "Limite do mês atingido: não é possível gerar novos designs com IA até o limite renovar.",
    hint: "Só contam as gerações concluídas com sucesso.",
  },
];

/** `Renova em 01/01/2027`: when the monthly counters start over (`monthlyPeriod.end`). */
export function monthlyResetText(periodEnd: string | null | undefined): string | undefined {
  const date = formatDate(periodEnd);
  return date === "—" ? undefined : `Renova em ${date}.`;
}

export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, StatusMeta> = {
  none: { label: "Sem assinatura", tone: "neutral" },
  incomplete: { label: "Pagamento pendente", tone: "warning" },
  incomplete_expired: { label: "Pagamento expirado", tone: "danger" },
  trialing: { label: "Período de teste", tone: "info" },
  active: { label: "Ativa", tone: "success" },
  past_due: { label: "Pagamento em atraso", tone: "warning" },
  canceled: { label: "Cancelada", tone: "neutral" },
  unpaid: { label: "Não paga", tone: "danger" },
  paused: { label: "Pausada", tone: "warning" },
};

export const FEE_STATUS: Record<FeePeriod["status"], StatusMeta> = {
  invoiced: { label: "Faturada", tone: "info" },
  paid: { label: "Paga", tone: "success" },
  waived: { label: "Isenta", tone: "neutral" },
};

export const FEE_KIND: Record<FeePeriod["kind"], string> = {
  renewal: "Renovação",
  final: "Encerramento",
};

/** Statuses where the paid plan is in force (`past_due` keeps it while Stripe retries the card). */
const ENTITLED: readonly SubscriptionStatus[] = ["trialing", "active", "past_due"];

export function hasActiveSubscription(subscription: Pick<NonNullable<BillingOverview["subscription"]>, "status"> | null): boolean {
  return subscription !== null && ENTITLED.includes(subscription.status);
}

/** Checkout is only for tenants without an active subscription; everyone else changes plan in the portal. */
export function canStartCheckout(overview: Pick<BillingOverview, "enabled" | "subscription">): boolean {
  return overview.enabled && !hasActiveSubscription(overview.subscription);
}

export function canOpenPortal(overview: Pick<BillingOverview, "enabled" | "subscription">): boolean {
  return overview.enabled && overview.subscription !== null;
}

export function purchasablePlans(plans: PlanView[]): PlanView[] {
  return plans.filter((plan) => plan.purchasable);
}

export type CheckoutReturn = "success" | "cancelled" | null;

/** `?checkout=` query value Stripe returns with. Anything else is ignored. */
export function parseCheckoutReturn(value: string | string[] | undefined): CheckoutReturn {
  const first = Array.isArray(value) ? value[0] : value;
  return first === "success" || first === "cancelled" ? first : null;
}

/** Stripe URLs must be https (plain http only for local fakes of Stripe in development). */
export function isSafeRedirectUrl(value: string, allowLocalHttp = false): boolean {
  try {
    const url = new URL(value);
    if (url.username || url.password) return false;
    if (url.protocol === "https:") return true;
    return allowLocalHttp && url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

/** Revenue-fee history totals (renewal and final fees together). */
export function totalFees(periods: Pick<FeePeriod, "feeCents">[]): number {
  return periods.reduce((sum, period) => sum + period.feeCents, 0);
}
