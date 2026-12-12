"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm } from "@/lib/actions/form";
import { fail, ok, type ActionFailure, type ActionResult } from "@/lib/actions/result";
import { withAdmin } from "@/lib/actions/admin-action";
import { admin } from "@/lib/api/admin";
import type { AdminAnnouncementPreview, AdminTenantRow } from "@/lib/api/types";
import { explainAnnouncementFailure } from "@/lib/domain/announcements";
import { createAnnouncementFormSchema, updateAnnouncementFormSchema } from "@/lib/schemas/admin-announcements";

const idSchema = z.guid();
const expectedSchema = z.number().int().min(1).max(1_000_000);

function refresh(announcementId: string) {
  revalidatePath("/admin/announcements");
  revalidatePath(`/admin/announcements/${announcementId}`);
}

function explained<R extends { ok: true }>(result: R | ActionFailure): R | ActionFailure {
  return result.ok ? result : explainAnnouncementFailure(result);
}

/** Saves a new draft; nothing is sent. */
export async function createAnnouncementAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(createAnnouncementFormSchema, formData);
  if (!parsed.success) return parsed.failure;
  const { idempotencyKey, input } = parsed.data;

  return explained(
    await withAdmin(async () => {
      const announcement = await admin.createAnnouncement(input, idempotencyKey);
      refresh(announcement.id);
      return ok({ message: "Rascunho salvo.", redirectTo: `/admin/announcements/${announcement.id}` });
    }),
  );
}

/** Saves the draft (only drafts can change). */
export async function updateAnnouncementAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(updateAnnouncementFormSchema, formData);
  if (!parsed.success) return parsed.failure;
  const { announcementId, input } = parsed.data;

  return explained(
    await withAdmin(async () => {
      await admin.updateAnnouncement(announcementId, input);
      refresh(announcementId);
      return ok({ message: "Rascunho salvo.", redirectTo: `/admin/announcements/${announcementId}` });
    }),
  );
}

/** The e-mail exactly as it will be sent (sends nothing). */
export async function previewAnnouncementAction(announcementId: string): Promise<ActionResult<{ preview: AdminAnnouncementPreview }>> {
  const id = idSchema.safeParse(announcementId);
  if (!id.success) return fail("Comunicado inválido.");
  return explained(await withAdmin(async () => ok({ preview: await admin.previewAnnouncement(id.data) })));
}

/** Sends the announcement only to the signed-in admin's own e-mail. */
export async function testAnnouncementAction(announcementId: string): Promise<ActionResult> {
  const id = idSchema.safeParse(announcementId);
  if (!id.success) return fail("Comunicado inválido.");
  return explained(
    await withAdmin(async () => {
      const { sentTo } = await admin.testAnnouncement(id.data);
      return ok({ message: `Teste enviado para ${sentTo}.` });
    }),
  );
}

/** Starts the real send (in the background, on the API). `expectedRecipients` is what the confirmation dialog stated. */
export async function sendAnnouncementAction(announcementId: string, expectedRecipients: number): Promise<ActionResult> {
  const id = idSchema.safeParse(announcementId);
  if (!id.success) return fail("Comunicado inválido.");
  const expected = expectedSchema.safeParse(expectedRecipients);
  if (!expected.success) return fail("Ninguém receberia este comunicado.");

  return explained(
    await withAdmin(async () => {
      const { replayed } = await admin.sendAnnouncement(id.data, expected.data);
      refresh(id.data);
      return ok({ message: replayed ? "Este comunicado já estava sendo enviado." : "Envio iniciado. Acompanhe o progresso nesta página." });
    }),
  );
}

export type TenantOption = Pick<AdminTenantRow, "id" | "name" | "status" | "planName">;

/** Companies whose name (or exact id) matches, for the "empresas específicas" picker. */
export async function searchTenantsAction(query: string): Promise<ActionResult<{ tenants: TenantOption[] }>> {
  const q = query.trim().slice(0, 100);
  if (q.length < 2) return ok({ tenants: [] });
  return withAdmin(async () => {
    const { items } = await admin.tenants({ q, limit: 10 });
    return ok({ tenants: items.map(({ id, name, status, planName }) => ({ id, name, status, planName })) });
  });
}
