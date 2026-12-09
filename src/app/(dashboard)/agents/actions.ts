"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm } from "@/lib/actions/form";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { agents } from "@/lib/api/assistant";
import { createAgentSchema, updateAgentSchema } from "@/lib/schemas/assistant";

function refresh() {
  revalidatePath("/agents");
  revalidatePath("/channels");
}

export async function createAgentAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(createAgentSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("channels:manage", async ({ tenantId }) => {
    const agent = await agents.create(tenantId, parsed.data);
    refresh();
    return ok({ message: "Agente criado.", redirectTo: `/agents/${agent.id}` });
  });
}

export async function updateAgentAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(updateAgentSchema, formData);
  if (!parsed.success) return parsed.failure;
  const { agentId, ...patch } = parsed.data;

  return withTenant("channels:manage", async ({ tenantId }) => {
    await agents.update(tenantId, agentId, patch);
    refresh();
    revalidatePath(`/agents/${agentId}`);
    return ok({ message: "Agente salvo." });
  });
}

export async function deleteAgentAction(agentId: string): Promise<ActionResult> {
  const id = z.guid().safeParse(agentId);
  if (!id.success) return fail("Agente inválido.");

  return withTenant("channels:manage", async ({ tenantId }) => {
    await agents.remove(tenantId, id.data);
    refresh();
    return ok({ message: "Agente excluído.", redirectTo: "/agents" });
  });
}
