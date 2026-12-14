import type { AgentFunnelCounts, AgentFunnel } from "@/lib/api/types";
import { formatBRL } from "@/lib/format/money";
import { uuidOrUndefined } from "./ids";
import { firstParam, type SearchParams } from "./pagination";

export const PERIOD_PRESETS = [7, 30, 90] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];
export const PERIOD_LABELS: Record<PeriodPreset, string> = { 7: "Últimos 7 dias", 30: "Últimos 30 dias", 90: "Últimos 90 dias" };
export const DEFAULT_PERIOD_DAYS: PeriodPreset = 30;
/** What the API accepts at most (both ends included). */
export const MAX_PERIOD_DAYS = 366;

const DAY_MS = 86_400_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function dayTime(value: string): number | null {
  if (!DAY_RE.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value ? null : time;
}

const dayText = (time: number): string => new Date(time).toISOString().slice(0, 10);

export const addDays = (day: string, days: number): string => dayText((dayTime(day) ?? 0) + days * DAY_MS);

/** Days from `from` to `to`, both included. */
export const periodLength = (from: string, to: string): number => ((dayTime(to) ?? 0) - (dayTime(from) ?? 0)) / DAY_MS + 1;

/** Today on the Brasília calendar (the API reads the dates in that time zone). */
export function todayInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export interface AnalyticsQuery {
  from: string;
  to: string;
  /** The preset that matches the period, or null when the dates were chosen by hand. */
  days: PeriodPreset | null;
  storeId?: string;
  /** Why the dates in the URL were not used (the default period is shown instead). */
  error: string | null;
}

/** Reads the period and store of the URL. Invalid input is never forwarded to the API: the last 30 days are shown with an explanation. */
export function parseAnalyticsParams(params: SearchParams, today: string): AnalyticsQuery {
  const storeId = uuidOrUndefined(firstParam(params.storeId));
  const store = storeId ? { storeId } : {};
  const lastDays = (days: PeriodPreset, error: string | null = null): AnalyticsQuery => ({ from: addDays(today, 1 - days), to: today, days, error, ...store });

  const rawFrom = firstParam(params.from);
  const rawTo = firstParam(params.to);
  if (rawFrom || rawTo) {
    if ((rawFrom && dayTime(rawFrom) === null) || (rawTo && dayTime(rawTo) === null)) return lastDays(DEFAULT_PERIOD_DAYS, "Datas inválidas: use o formato AAAA-MM-DD.");
    const to = rawTo ?? today;
    const from = rawFrom ?? addDays(to, 1 - DEFAULT_PERIOD_DAYS);
    if (from > to) return lastDays(DEFAULT_PERIOD_DAYS, "A data inicial não pode ser depois da data final.");
    if (periodLength(from, to) > MAX_PERIOD_DAYS) return lastDays(DEFAULT_PERIOD_DAYS, `O período pode ter no máximo ${MAX_PERIOD_DAYS} dias.`);
    return { from, to, days: null, error: null, ...store };
  }

  const days = Number(firstParam(params.days));
  return lastDays((PERIOD_PRESETS as readonly number[]).includes(days) ? (days as PeriodPreset) : DEFAULT_PERIOD_DAYS);
}

/** `01/12/2026`, from `2026-12-01`. */
export const formatDay = (day: string): string => day.split("-").reverse().join("/");

export const periodLabel = (from: string, to: string): string => (from === to ? formatDay(from) : `${formatDay(from)} a ${formatDay(to)}`);

/** `part` as a percentage of `whole`; null without a base to compare with. */
export const ratio = (part: number, whole: number): number | null => (whole > 0 ? (part / whole) * 100 : null);

const share = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

/** `12,5%`, or a dash when there is nothing to compare with. */
export const formatShare = (value: number | null): string => (value === null ? "—" : `${share.format(value)}%`);

export interface FunnelStep {
  key: "conversations" | "answered" | "handedOff" | "customRequests" | "orders" | "paidOrders" | "revenue";
  label: string;
  value: number;
  /** What to show as the figure: a count, or the revenue in reais. */
  display: string;
  /** Conversion in relation to `shareOf`; null when it does not apply or there is no base. */
  share: number | null;
  /** What the percentage is relative to (“das conversas”, “dos pedidos”). */
  shareOf: string | null;
  /** Width of the bar, 0 to 100, relative to the conversations; null for steps that have no bar. */
  bar: number | null;
}

/** The funnel of one row (an agent or the total), in reading order. */
export function funnelSteps(counts: AgentFunnelCounts): FunnelStep[] {
  const { conversations } = counts;
  const bar = (value: number) => (conversations > 0 ? Math.min(100, (value / conversations) * 100) : 0);
  const step = (key: FunnelStep["key"], label: string, value: number, of: "conversations" | "orders" | null): FunnelStep => ({
    key,
    label,
    value,
    display: String(value),
    share: of === "conversations" ? ratio(value, conversations) : of === "orders" ? ratio(value, counts.orders) : null,
    shareOf: of === "conversations" ? "das conversas" : of === "orders" ? "dos pedidos" : null,
    bar: bar(value),
  });
  return [
    { ...step("conversations", "Conversas", conversations, null), bar: conversations > 0 ? 100 : 0 },
    step("answered", "Respondidas pelo agente", counts.answered, "conversations"),
    step("handedOff", "Passaram para uma pessoa", counts.handedOff, "conversations"),
    step("customRequests", "Pedidos avulsos", counts.customRequests, "conversations"),
    step("orders", "Pedidos", counts.orders, "conversations"),
    step("paidOrders", "Pagos", counts.paidOrders, "orders"),
    { key: "revenue", label: "Receita", value: counts.revenueCents, display: formatBRL(counts.revenueCents), share: null, shareOf: null, bar: null },
  ];
}

/** One sentence per step for screen readers and tooltips: `Pagos: 2, 66,7% dos pedidos`. */
export const stepSummary = (step: FunnelStep): string => `${step.label}: ${step.display}${step.share !== null && step.shareOf ? `, ${formatShare(step.share)} ${step.shareOf}` : ""}`;

/** Whether the period has anything to show (conversations started or agent replies sent). */
export const hasFunnelData = (funnel: Pick<AgentFunnel, "agents">): boolean => funnel.agents.some((agent) => agent.conversations > 0 || agent.aiReplies > 0);
