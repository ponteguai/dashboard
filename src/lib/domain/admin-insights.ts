import type { ChannelAttentionReason } from "@/lib/api/types";
import { monthLabel } from "./admin";
import type { StatusMeta } from "./status";

// ---------------------------------------------------------------- WhatsApp channels of every company

export const CHANNEL_ATTENTION: Record<ChannelAttentionReason, StatusMeta & { hint: string }> = {
  disconnected: { label: "Desconectado", tone: "danger", hint: "O número está desconectado do WhatsApp." },
  no_agent: { label: "Sem agente", tone: "warning", hint: "Nenhum agente de IA está ligado a este número." },
  agent_inactive: { label: "Agente desativado", tone: "warning", hint: "O agente ligado a este número está desativado." },
  agent_not_answering: { label: "Agente sem responder", tone: "danger", hint: "Mensagem de cliente das últimas 24 h sem resposta há mais de 15 min." },
};

export const channelAttentionMeta = (reason: string): StatusMeta & { hint: string } =>
  CHANNEL_ATTENTION[reason as ChannelAttentionReason] ?? { label: reason, tone: "neutral", hint: "" };

export const CHANNEL_STATUS_FILTERS = [
  { value: "connected", label: "Conectados" },
  { value: "connecting", label: "Conectando" },
  { value: "created", label: "Criados" },
  { value: "disconnected", label: "Desconectados" },
] as const;

/** `?attention=1|true|on` (the checkbox of the filter form). */
export function attentionFilter(value: string | string[] | undefined): boolean {
  const text = (Array.isArray(value) ? value[0] : value)?.trim().toLowerCase();
  return text === "1" || text === "true" || text === "on";
}

// ---------------------------------------------------------------- AI usage per company

/** The calendar month in Brazil (UTC-3), the window the plan limits count in: `2026-12`. */
export function currentUsageMonth(now: Date = new Date()): string {
  const local = new Date(now.getTime() - 3 * 60 * 60_000);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** A `YYYY-MM` from the URL that the API accepts (not in the future, 2020 or later); anything else is undefined. */
export function pickUsageMonth(value: string | string[] | undefined, now: Date = new Date()): string | undefined {
  const text = (Array.isArray(value) ? value[0] : value)?.trim();
  if (!text || !/^(20\d{2})-(0[1-9]|1[0-2])$/.test(text) || text < "2020-01") return undefined;
  return text <= currentUsageMonth(now) ? text : undefined;
}

/** The last `count` months, newest first, for the month selector. */
export function usageMonthOptions(now: Date = new Date(), count = 12): { value: string; label: string }[] {
  const [year, month] = currentUsageMonth(now).split("-").map(Number) as [number, number];
  return Array.from({ length: count }, (_, back) => {
    const date = new Date(Date.UTC(year, month - 1 - back, 1));
    const value = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    return { value, label: monthLabel(value) };
  });
}

export type PlanUsageLevel = "unlimited" | "ok" | "warning" | "over";

/** 80% of the plan limit is a warning; 100% means the company should move up a plan. */
export function planUsageLevel(percentUsed: number | null): PlanUsageLevel {
  if (percentUsed === null) return "unlimited";
  if (percentUsed >= 100) return "over";
  return percentUsed >= 80 ? "warning" : "ok";
}

/** Width of the progress bar, 0-100. */
export const usageBarWidth = (percentUsed: number | null): number => (percentUsed === null ? 0 : Math.min(100, Math.max(0, percentUsed)));
