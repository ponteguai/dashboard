"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm } from "@/lib/actions/form";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { orderRequests } from "@/lib/api/assistant";
import { approveOrderRequestSchema } from "@/lib/schemas/assistant";

function refresh() {
  revalidatePath("/order-requests");
  revalidatePath("/orders");
  // The sidebar badge counts pending requests
  revalidatePath("/", "layout");
}

/** Approving prices every line and creates the real order (pending payment). */
export async function approveOrderRequestAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(approveOrderRequestSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("orders:write", async ({ tenantId }) => {
    const order = await orderRequests.approve(tenantId, parsed.data.requestId, parsed.data.unitPricesCents);
    refresh();
    return ok({ message: "Pedido criado a partir da solicitação.", redirectTo: `/orders/${order.id}` });
  });
}

export async function rejectOrderRequestAction(requestId: string): Promise<ActionResult> {
  const id = z.guid().safeParse(requestId);
  if (!id.success) return fail("Solicitação inválida.");

  return withTenant("orders:write", async ({ tenantId }) => {
    await orderRequests.reject(tenantId, id.data);
    refresh();
    return ok({ message: "Solicitação recusada." });
  });
}
