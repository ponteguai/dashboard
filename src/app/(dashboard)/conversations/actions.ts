"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm } from "@/lib/actions/form";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { conversations } from "@/lib/api/assistant";
import { CONVERSATION_STATUSES } from "@/lib/domain/assistant";
import { staffMessageSchema } from "@/lib/schemas/assistant";

function refresh(conversationId: string) {
  revalidatePath("/conversations");
  revalidatePath(`/conversations/${conversationId}`);
  // The sidebar badge counts conversations waiting for staff
  revalidatePath("/", "layout");
}

/** Replies as a person. The API puts the conversation in `human`, so the agent stops answering it. */
export async function sendStaffMessageAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(staffMessageSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("conversations:write", async ({ tenantId }) => {
    await conversations.send(tenantId, parsed.data.conversationId, parsed.data.text);
    refresh(parsed.data.conversationId);
    return ok({ message: "Mensagem enviada." });
  });
}

export async function setConversationStatusAction(conversationId: string, status: string): Promise<ActionResult> {
  const parsed = z.object({ id: z.guid(), status: z.enum(CONVERSATION_STATUSES) }).safeParse({ id: conversationId, status });
  if (!parsed.success) return fail("Dados inválidos.");

  return withTenant("conversations:write", async ({ tenantId }) => {
    await conversations.setStatus(tenantId, parsed.data.id, parsed.data.status);
    refresh(parsed.data.id);
    const message = { ai: "Conversa devolvida ao agente.", human: "Você assumiu a conversa.", closed: "Conversa encerrada." }[parsed.data.status];
    return ok({ message });
  });
}
