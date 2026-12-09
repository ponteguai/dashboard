import { apiFetch } from "./client";
import { ApiError } from "./errors";
import { parseUploadTicket, type UploadContentType, type UploadPurpose, type UploadTicket } from "@/lib/domain/uploads";

export interface UploadTicketRequest {
  contentType: UploadContentType;
  sizeBytes: number;
  purpose: UploadPurpose;
}

export const uploads = {
  /**
   * Asks for a signed, short-lived upload URL for one image. The file itself never passes through this server: the
   * browser PUTs it to `uploadUrl` with exactly the returned headers, then saves `publicUrl`.
   */
  async createTicket(tenantId: string, storeId: string, input: UploadTicketRequest): Promise<UploadTicket> {
    const raw = await apiFetch<unknown>(`/stores/${storeId}/uploads`, { method: "POST", tenantId, body: input });
    const parsed = parseUploadTicket(raw);
    if (!parsed.ok) throw new ApiError(502, "invalid_response", "The API returned an invalid upload ticket");
    return parsed.ticket;
  },
};
