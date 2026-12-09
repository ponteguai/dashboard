"use server";

import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { uploads } from "@/lib/api/uploads";
import { API_MAX_UPLOAD_BYTES, UPLOAD_CONTENT_TYPES, UPLOAD_PURPOSES, type UploadTicket } from "@/lib/domain/uploads";

const requestSchema = z.object({
  storeId: z.guid(),
  contentType: z.enum(UPLOAD_CONTENT_TYPES),
  sizeBytes: z.number().int().min(1).max(API_MAX_UPLOAD_BYTES),
  purpose: z.enum(UPLOAD_PURPOSES),
});

/**
 * Step 1 of an image upload: asks the API for a signed URL. This has to run on the server (the Clerk token never reaches
 * the browser); step 2, the PUT of the file bytes, is done by the browser straight to `ticket.uploadUrl`.
 * Needs `catalog:write` (what the API requires); the 429/503 answers keep their `Retry-After` in the message.
 */
export async function requestUploadTicketAction(input: {
  storeId: string;
  contentType: string;
  sizeBytes: number;
  purpose: string;
}): Promise<ActionResult<{ ticket: UploadTicket }>> {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return fail("Arquivo inválido. Use uma imagem JPEG, PNG, WebP ou AVIF.");
  const { storeId, ...request } = parsed.data;

  return withTenant("catalog:write", async ({ tenantId }) => ok({ ticket: await uploads.createTicket(tenantId, storeId, request) }));
}
