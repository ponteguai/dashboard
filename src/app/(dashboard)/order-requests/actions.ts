"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm } from "@/lib/actions/form";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { orderRequests } from "@/lib/api/assistant";
import { approveOrderRequestSchema } from "@/lib/schemas/assistant";
import type { QuoteNotice } from "@/lib/api/types";

function refresh() {
  revalidatePath("/order-requests");
  revalidatePath("/orders");
  // The sidebar badge counts pending requests
  revalidatePath("/", "layout");
}

/** Approving prices every line and creates the real order (pending payment); the customer is sent the quote on WhatsApp unless the box was cleared. */
export async function approveOrderRequestAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(approveOrderRequestSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("orders:write", async ({ tenantId }) => {
    const order = await orderRequests.approve(tenantId, parsed.data.requestId, parsed.data.unitPricesCents, parsed.data.notifyCustomer);
    refresh();
    return ok({ message: QUOTE_MESSAGES[order.customerNotification], redirectTo: `/orders/${order.id}` });
  });
}

const QUOTE_MESSAGES: Record<QuoteNotice, string> = {
  sent: "Pedido criado e cotação enviada ao cliente por WhatsApp.",
  no_channel: "Pedido criado. A loja não tem um canal de WhatsApp conectado, então o cliente não recebeu a cotação: avise-o por outro meio.",
  failed: "Pedido criado, mas não foi possível enviar a cotação por WhatsApp: avise o cliente.",
  skipped: "Pedido criado a partir da solicitação.",
};

export async function rejectOrderRequestAction(requestId: string): Promise<ActionResult> {
  const id = z.guid().safeParse(requestId);
  if (!id.success) return fail("Solicitação inválida.");

  return withTenant("orders:write", async ({ tenantId }) => {
    await orderRequests.reject(tenantId, id.data);
    refresh();
    return ok({ message: "Solicitação recusada." });
  });
}
