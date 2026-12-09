"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm } from "@/lib/actions/form";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { channels } from "@/lib/api/assistant";
import type { Channel, ChannelStatus } from "@/lib/api/types";
import { qrImageSrc, sanitizePairingCode } from "@/lib/domain/assistant";
import { createChannelSchema, updateChannelSchema } from "@/lib/schemas/assistant";

export interface PairingData {
  /** Ready-to-use `data:image/...` URL, already validated; null when the gateway sent no (valid) QR. */
  qrSrc: string | null;
  pairingCode: string | null;
}

function refresh() {
  revalidatePath("/channels");
  revalidatePath("/agents");
}

export async function createChannelAction(_previous: unknown, formData: FormData): Promise<ActionResult<{ channel: Channel } & PairingData>> {
  const parsed = parseForm(createChannelSchema, formData);
  if (!parsed.success) return parsed.failure;
  const { storeId, name, integration, agentId, accessToken, phoneNumberId, businessId } = parsed.data;

  return withTenant("channels:manage", async ({ tenantId }) => {
    const created = await channels.create(tenantId, {
      storeId,
      name,
      integration,
      agentId,
      ...(integration === "cloud" ? { cloud: { accessToken: accessToken ?? "", phoneNumberId: phoneNumberId ?? "", ...(businessId ? { businessId } : {}) } } : {}),
    });
    refresh();
    return ok({
      message: "Canal criado.",
      channel: created.channel,
      qrSrc: qrImageSrc(created.qrBase64),
      pairingCode: sanitizePairingCode(created.pairingCode),
    });
  });
}

export async function updateChannelAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(updateChannelSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("channels:manage", async ({ tenantId }) => {
    await channels.update(tenantId, parsed.data.channelId, { name: parsed.data.name, agentId: parsed.data.agentId });
    refresh();
    return ok({ message: "Canal atualizado." });
  });
}

export async function deleteChannelAction(channelId: string): Promise<ActionResult> {
  const id = z.guid().safeParse(channelId);
  if (!id.success) return fail("Canal inválido.");

  return withTenant("channels:manage", async ({ tenantId }) => {
    await channels.remove(tenantId, id.data);
    refresh();
    revalidatePath("/conversations");
    return ok({ message: "Canal removido." });
  });
}

/** Asks for a fresh QR / pairing code (also syncs the connection status on the API side). */
export async function connectChannelAction(channelId: string): Promise<ActionResult<{ status: ChannelStatus } & PairingData>> {
  const id = z.guid().safeParse(channelId);
  if (!id.success) return fail("Canal inválido.");

  return withTenant("channels:manage", async ({ tenantId }) => {
    const connection = await channels.connect(tenantId, id.data);
    refresh();
    return ok({ status: connection.status, qrSrc: qrImageSrc(connection.qrBase64), pairingCode: sanitizePairingCode(connection.pairingCode) });
  });
}

/**
 * Cheap status check used while the pairing dialog is open: reads the stored status, which the gateway keeps current
 * through its connection webhook (calling `connect` again would generate a new QR code each time).
 */
export async function channelStatusAction(channelId: string): Promise<ActionResult<{ status: ChannelStatus; phoneNumber: string | null }>> {
  const id = z.guid().safeParse(channelId);
  if (!id.success) return fail("Canal inválido.");

  return withTenant("read", async ({ tenantId }) => {
    const channel = (await channels.list(tenantId)).find((candidate) => candidate.id === id.data);
    if (!channel) return ok({ status: "disconnected" as const, phoneNumber: null });
    return ok({ status: channel.status, phoneNumber: channel.phoneNumber });
  });
}
