"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { orders } from "@/lib/api/orders";
import { REFUND_REASONS, type Refund } from "@/lib/api/types";
import { IDEMPOTENCY_KEY_RE } from "@/lib/domain/idempotency";
import { REFUND_NOTE_MAX } from "@/lib/domain/refunds";
import { formatBRL } from "@/lib/format/money";

const refundSchema = z.object({
  orderId: z.guid(),
  idempotencyKey: z.string().regex(IDEMPOTENCY_KEY_RE),
  amountCents: z.number().int().min(1).max(1_000_000_000),
  reason: z.enum(REFUND_REASONS),
  note: z.string().trim().max(REFUND_NOTE_MAX, `Observação: use no máximo ${REFUND_NOTE_MAX} caracteres.`).optional(),
  manual: z.boolean(),
});

export type RefundActionInput = z.input<typeof refundSchema>;

const CONFLICT = { conflict: "Esta tentativa de reembolso já foi usada com outros dados. Feche o diálogo e abra de novo para gerar uma nova." };

/**
 * Refunds (part of) a paid order. Needs `orders:refund` (owner/admin). The idempotency key comes from the dialog so a
 * retry after a timeout replays the first answer instead of refunding twice; `manual` only records a refund done elsewhere.
 */
export async function createRefundAction(input: RefundActionInput): Promise<ActionResult<{ refund: Refund; replayed: boolean }>> {
  const parsed = refundSchema.safeParse(input);
  if (!parsed.success) {
    const note = parsed.error.issues.find((issue) => issue.path[0] === "note");
    return fail(note?.message ?? "Revise os dados do reembolso e tente novamente.", note ? { fieldErrors: { note: note.message } } : {});
  }
  const { orderId, idempotencyKey, note, ...body } = parsed.data;

  return withTenant(
    "orders:refund",
    async ({ tenantId }) => {
      const { refund, replayed } = await orders.createRefund(tenantId, orderId, { ...body, ...(note ? { note } : {}) }, idempotencyKey);
      revalidatePath(`/orders/${orderId}`);
      revalidatePath("/orders");
      revalidatePath("/");
      const value = formatBRL(refund.amountCents);
      const message =
        refund.status === "pending"
          ? `Reembolso de ${value} enviado. Aguardando a confirmação do Pagar.me.`
          : refund.source === "manual"
            ? `Reembolso manual de ${value} registrado.`
            : `Reembolso de ${value} concluído.`;
      return ok({ message: replayed ? `${message} (esta tentativa já tinha sido recebida: nada foi reembolsado de novo)` : message, refund, replayed });
    },
    CONFLICT,
  );
}
