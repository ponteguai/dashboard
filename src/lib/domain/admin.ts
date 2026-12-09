import type { AdminTenantDetail, RefundResolution } from "@/lib/api/types";
import { formatBRL } from "@/lib/format/money";
import type { StatusMeta } from "./status";

export const SUSPENSION_REASON_MIN = 3;
export const SUSPENSION_REASON_MAX = 500;

export type ReasonCheck = { ok: true; reason: string } | { ok: false; message: string };

/** The API needs a reason of 3-500 characters to suspend or reinstate a company (it is audited). */
export function checkSuspensionReason(raw: string): ReasonCheck {
  const reason = raw.trim().replace(/\s+/g, " ");
  if (reason.length < SUSPENSION_REASON_MIN) return { ok: false, message: `Informe o motivo (pelo menos ${SUSPENSION_REASON_MIN} caracteres).` };
  if (reason.length > SUSPENSION_REASON_MAX) return { ok: false, message: `O motivo pode ter no máximo ${SUSPENSION_REASON_MAX} caracteres.` };
  return { ok: true, reason };
}

export const TENANT_STATUS: Record<"active" | "suspended", StatusMeta> = {
  active: { label: "Ativa", tone: "success" },
  suspended: { label: "Suspensa", tone: "danger" },
};

export const tenantStatusMeta = (status: string): StatusMeta => TENANT_STATUS[status as "active" | "suspended"] ?? { label: status, tone: "neutral" };

export const TENANT_STATUS_FILTERS = [
  { value: "active", label: "Ativas" },
  { value: "suspended", label: "Suspensas" },
] as const;

export const AI_JOB_STATUS_FILTERS = [
  { value: "dead", label: "Mortas (esgotaram as tentativas)" },
  { value: "failed", label: "Com falha (vão tentar de novo)" },
] as const;

export const DOMAIN_STATUS_FILTERS = [
  { value: "pending", label: "Pendentes" },
  { value: "failed", label: "Com falha" },
  { value: "active", label: "Ativos" },
] as const;

export const FEE_PERIOD_STATUS_FILTERS = [
  { value: "overdue", label: "Em atraso (faturada há mais de 14 dias do fim do período)" },
  { value: "invoiced", label: "Faturadas" },
  { value: "paid", label: "Pagas" },
  { value: "waived", label: "Dispensadas" },
] as const;

type Option = { readonly value: string };

/** One of the offered filter values, or undefined (anything else is never forwarded to the API). */
export function pickFilter(value: string | string[] | undefined, options: readonly Option[]): string | undefined {
  const text = (Array.isArray(value) ? value[0] : value)?.trim();
  return text && options.some((option) => option.value === text) ? text : undefined;
}

/** Free text of a search box: trimmed, limited, blank = undefined. */
export function searchText(value: string | string[] | undefined, max = 100): string | undefined {
  const text = (Array.isArray(value) ? value[0] : value)?.trim().slice(0, max);
  return text ? text : undefined;
}

/** `planKey` filter: the API's plan keys are slugs. */
export function planKeyFilter(value: string | string[] | undefined): string | undefined {
  const text = (Array.isArray(value) ? value[0] : value)?.trim().toLowerCase();
  return text && /^[a-z0-9_-]{1,40}$/.test(text) ? text : undefined;
}

export interface MonthBar {
  month: string;
  /** "dez/2026". */
  label: string;
  gmvCents: number;
  orders: number;
  /** 0-100 for the bar width; 0 for months without sales. */
  percent: number;
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** `2026-12` -> `dez/2026`; anything else is shown as is. */
export function monthLabel(month: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  return match ? `${MONTHS[Number(match[2]) - 1]}/${match[1]}` : month;
}

/** The bars of the GMV chart: widths relative to the best month (oldest first), never NaN. */
export function gmvBars(gmvByMonth: AdminTenantDetail["gmvByMonth"]): MonthBar[] {
  const max = Math.max(0, ...gmvByMonth.map((entry) => entry.gmvCents));
  return [...gmvByMonth]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((entry) => ({
      month: entry.month,
      label: monthLabel(entry.month),
      gmvCents: entry.gmvCents,
      orders: entry.orders,
      percent: max > 0 ? Math.round((Math.max(0, entry.gmvCents) / max) * 100) : 0,
    }));
}

/** Text alternative of the chart for screen readers. */
export function gmvSummary(bars: readonly MonthBar[]): string {
  if (bars.length === 0) return "Sem vendas nos últimos meses.";
  return bars.map((bar) => `${bar.label}: ${formatBRL(bar.gmvCents)} em ${bar.orders} ${bar.orders === 1 ? "pedido" : "pedidos"}`).join("; ");
}

/** "3 de 5" / "2 (sem limite)" for the usage-vs-limit lines. */
export function usageText(used: number, limit: number | null): string {
  return limit === null ? `${used} (sem limite)` : `${used} de ${limit}`;
}

/** Share of the limit used, 0-100, null when there is no limit. */
export function usagePercent(used: number, limit: number | null): number | null {
  if (limit === null || limit <= 0) return null;
  return Math.min(100, Math.round((used / limit) * 100));
}

export const AI_JOB_STATUS_LABELS: Record<string, string> = {
  dead: "Morta",
  failed: "Com falha",
  queued: "Na fila",
  pending: "Na fila",
  running: "Executando",
  processing: "Executando",
  done: "Concluída",
  succeeded: "Concluída",
};

export const aiJobStatusLabel = (status: string): string => AI_JOB_STATUS_LABELS[status] ?? status;

/** Jobs the admin may re-queue (the API answers 404 for any other status). */
export const isRetryableAiJob = (status: string): boolean => status === "dead" || status === "failed";

// ---------------------------------------------------------------- pending refunds (resolve)

export const REFUND_STATUS_FILTERS = [
  { value: "pending", label: "Pendentes" },
  { value: "succeeded", label: "Concluídos" },
  { value: "failed", label: "Com falha" },
] as const;

/** A pending refund can be resolved only this long after it was requested (the API answers 422 before). */
export const REFUND_STUCK_AFTER_MINUTES = 15;
export const RESOLVE_NOTE_MIN = 3;
export const RESOLVE_NOTE_MAX = 300;

export const RESOLVE_OUTCOME_LABELS: Record<RefundResolution, { label: string; hint: string }> = {
  succeeded: {
    label: "O dinheiro foi devolvido ao comprador (concluído)",
    hint: "O pedido passa a contar o valor como reembolsado, o status do pagamento muda e o comprador recebe o e-mail de reembolso.",
  },
  failed: {
    label: "O dinheiro não foi devolvido (não realizado)",
    hint: "O valor reservado é liberado e o reembolso fica como falho; a observação vira o motivo. A equipe da empresa pode tentar de novo.",
  },
};

export type NoteCheck = { ok: true; note: string } | { ok: false; message: string };

/** The note is required (3-300 characters): it is audited and, for `failed`, shown to the company as the failure reason. */
export function checkResolveNote(raw: string): NoteCheck {
  const note = raw.trim().replace(/\s+/g, " ");
  if (note.length < RESOLVE_NOTE_MIN) return { ok: false, message: `Descreva o que você conferiu no Pagar.me (pelo menos ${RESOLVE_NOTE_MIN} caracteres).` };
  if (note.length > RESOLVE_NOTE_MAX) return { ok: false, message: `A observação pode ter no máximo ${RESOLVE_NOTE_MAX} caracteres.` };
  return { ok: true, note };
}

/** What the person is told after resolving; a replay says nothing changed. */
export function resolveResultMessage(outcome: RefundResolution, replayed: boolean, amountCents: number): string {
  const value = formatBRL(amountCents);
  if (replayed) return `Este reembolso de ${value} já estava ${outcome === "succeeded" ? "concluído" : "não realizado"}: nada mudou.`;
  return outcome === "succeeded" ? `Reembolso de ${value} marcado como concluído. O pedido e o comprador foram atualizados.` : `Reembolso de ${value} marcado como não realizado. O valor foi liberado.`;
}

/** "há 5 min", "há 3 h", "há 2 dias" for how long a refund has been pending. */
export function ageLabel(iso: string, now: Date = new Date()): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 60_000));
  if (Number.isNaN(minutes)) return "—";
  if (minutes < 1) return "agora há pouco";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `há ${hours} h`;
  return `há ${Math.floor(hours / 24)} dias`;
}

/** Minutes left until a pending refund can be resolved (0 when it already can). */
export function minutesUntilResolvable(createdAtIso: string, now: Date = new Date()): number {
  const elapsed = Math.floor((now.getTime() - Date.parse(createdAtIso)) / 60_000);
  return Number.isNaN(elapsed) ? REFUND_STUCK_AFTER_MINUTES : Math.max(0, REFUND_STUCK_AFTER_MINUTES - elapsed);
}
