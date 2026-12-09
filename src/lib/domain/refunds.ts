import type { Refund, RefundReason, RefundSource, RefundStatus } from "@/lib/api/types";
import type { StatusMeta } from "./status";

export const REFUND_REASON_LABELS: Record<RefundReason, string> = {
  customer_request: "Pedido do cliente",
  duplicate: "Cobrança em duplicidade",
  fraud: "Suspeita de fraude",
  out_of_stock: "Item em falta",
  other: "Outro motivo",
};

export const REFUND_STATUS: Record<RefundStatus, StatusMeta> = {
  pending: { label: "Em processamento", tone: "warning" },
  succeeded: { label: "Reembolsado", tone: "success" },
  failed: { label: "Falhou", tone: "danger" },
};

export const REFUND_SOURCE_LABELS: Record<RefundSource, string> = {
  gateway: "Pelo Pagar.me",
  manual: "Registro manual",
  external: "Feito direto no Pagar.me",
};

export const REFUND_SOURCE_HINTS: Record<RefundSource, string> = {
  gateway: "O dinheiro foi devolvido pela conta Pagar.me da loja.",
  manual: "O dinheiro foi devolvido fora do Pagar.me e só foi registrado aqui.",
  external: "O reembolso foi feito no painel do Pagar.me, não por este painel.",
};

export const refundReasonLabel = (reason: string): string => REFUND_REASON_LABELS[reason as RefundReason] ?? reason;

/** Money reserved by refunds the gateway has not confirmed yet. */
export function pendingRefundCents(refunds: ReadonlyArray<Pick<Refund, "status" | "amountCents">>): number {
  return refunds.filter((refund) => refund.status === "pending").reduce((sum, refund) => sum + refund.amountCents, 0);
}

export interface RefundSummary {
  /** What the buyer paid (the order total). */
  paidCents: number;
  /** Already returned (succeeded refunds). */
  refundedCents: number;
  /** Reserved by refunds still being processed. */
  pendingCents: number;
  /** What can still be refunded right now. */
  remainingCents: number;
  /** What the store kept: paid minus refunded. */
  netCents: number;
}

export function refundSummary(order: { totalCents: number; refundedCents: number }, refunds: ReadonlyArray<Pick<Refund, "status" | "amountCents">> = []): RefundSummary {
  const refundedCents = Math.min(Math.max(order.refundedCents, 0), order.totalCents);
  const pendingCents = pendingRefundCents(refunds);
  return {
    paidCents: order.totalCents,
    refundedCents,
    pendingCents,
    remainingCents: Math.max(0, order.totalCents - refundedCents - pendingCents),
    netCents: order.totalCents - refundedCents,
  };
}

/** Whether the "Reembolsar" button is offered: a paid order with money left, for a role that may refund. */
export function canOfferRefund(order: { paidAt: string | null; totalCents: number; refundedCents: number }, allowed: boolean, refunds: ReadonlyArray<Pick<Refund, "status" | "amountCents">> = []): boolean {
  return allowed && order.paidAt !== null && refundSummary(order, refunds).remainingCents > 0;
}

export type RefundAmountMode = "full" | "partial";

export type AmountCheck = { ok: true; amountCents: number } | { ok: false; message: string };

/** The amount to send: the whole remainder for a full refund, otherwise what was typed (1 centavo up to the remainder). */
export function resolveRefundAmount(mode: RefundAmountMode, typedCents: number | null, remainingCents: number): AmountCheck {
  if (remainingCents <= 0) return { ok: false, message: "Não há mais valor a reembolsar neste pedido." };
  if (mode === "full") return { ok: true, amountCents: remainingCents };
  if (typedCents === null || typedCents < 1) return { ok: false, message: "Informe o valor a reembolsar." };
  if (!Number.isSafeInteger(typedCents)) return { ok: false, message: "Valor inválido." };
  if (typedCents > remainingCents) return { ok: false, message: "O valor é maior do que ainda pode ser reembolsado." };
  return { ok: true, amountCents: typedCents };
}

export const REFUND_NOTE_MAX = 500;

/** Where a failure of a gateway refund leaves the operator: only `refund_not_supported` offers the manual path. */
export function offersManualRefund(failureCode: string | undefined): boolean {
  return failureCode === "refund_not_supported";
}

/** Payment/refund state of an order for the header summary (partial or full). */
export function refundStateLabel(order: { totalCents: number; refundedCents: number }): "none" | "partial" | "full" {
  if (order.refundedCents <= 0) return "none";
  return order.refundedCents >= order.totalCents ? "full" : "partial";
}
