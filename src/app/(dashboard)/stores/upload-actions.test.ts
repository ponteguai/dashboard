import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ unstable_rethrow: () => undefined }));
vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/api/uploads", () => ({ uploads: { createTicket: vi.fn() } }));

import { ApiError } from "@/lib/api/errors";
import { uploads } from "@/lib/api/uploads";
import { can } from "@/lib/auth/permissions";
import { getSession } from "@/lib/auth/session";
import type { Role } from "@/lib/api/types";
import { requestUploadTicketAction } from "./upload-actions";

const STORE = "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f";
const request = { storeId: STORE, contentType: "image/png", sizeBytes: 2048, purpose: "product" };
const ticket = {
  uploadUrl: "https://abc.supabase.co/storage/v1/object/upload/sign/b/k.png?token=t",
  method: "PUT" as const,
  headers: { "Content-Type": "image/png" },
  publicUrl: "https://abc.supabase.co/storage/v1/object/public/b/k.png",
  expiresAt: "2026-12-06T14:00:00.000Z",
  maxBytes: 5242880,
};

function signedInAs(role: Role) {
  vi.mocked(getSession).mockResolvedValue({
    tenant: { tenantId: "tenant-1", tenantName: "Acme", role },
    can: (permission: Parameters<typeof can>[1]) => can(role, permission),
  } as never);
}

describe("requestUploadTicketAction", () => {
  beforeEach(() => {
    vi.mocked(uploads.createTicket).mockReset();
    signedInAs("operator");
  });

  it("returns the signed ticket for the active tenant", async () => {
    vi.mocked(uploads.createTicket).mockResolvedValue(ticket);
    const result = await requestUploadTicketAction(request);

    expect(result).toEqual({ ok: true, ticket });
    expect(uploads.createTicket).toHaveBeenCalledWith("tenant-1", STORE, { contentType: "image/png", sizeBytes: 2048, purpose: "product" });
  });

  it("rejects a bad request before calling the API", async () => {
    for (const bad of [
      { ...request, contentType: "image/svg+xml" },
      { ...request, contentType: "image/gif" },
      { ...request, sizeBytes: 0 },
      { ...request, sizeBytes: 26 * 1024 * 1024 },
      { ...request, sizeBytes: 1.5 },
      { ...request, purpose: "avatar" },
      { ...request, storeId: "not-a-uuid" },
    ]) {
      expect(await requestUploadTicketAction(bad)).toMatchObject({ ok: false, error: "Arquivo inválido. Use uma imagem JPEG, PNG, WebP ou AVIF." });
    }
    expect(uploads.createTicket).not.toHaveBeenCalled();
  });

  it("needs catalog:write: support users are refused without reaching the API", async () => {
    signedInAs("support");
    expect(await requestUploadTicketAction(request)).toMatchObject({ ok: false, code: "forbidden" });
    expect(uploads.createTicket).not.toHaveBeenCalled();
  });

  it("maps 429 with Retry-After, 503 (no storage / outage), 404 and 400 to pt-BR failures", async () => {
    const failWith = (error: ApiError) => {
      vi.mocked(uploads.createTicket).mockRejectedValueOnce(error);
      return requestUploadTicketAction(request);
    };

    expect(await failWith(new ApiError(429, "rate_limited", "too many upload requests for this store", 12))).toMatchObject({
      ok: false,
      code: "rate_limited",
      error: "Muitas tentativas em pouco tempo. Tente novamente em 12 segundos.",
    });
    expect(await failWith(new ApiError(503, "service_unavailable", "image uploads are not configured on this server"))).toMatchObject({
      ok: false,
      code: "service_unavailable",
      error: expect.stringContaining("não está configurado"),
    });
    expect(await failWith(new ApiError(404, "not_found", "Store x not found"))).toMatchObject({ ok: false, code: "not_found", error: "Registro não encontrado." });
    expect(await failWith(new ApiError(400, "validation_error", "images can have at most 5242880 bytes (5.0 MB)"))).toMatchObject({
      ok: false,
      error: "A imagem é grande demais: o máximo é 5 MB.",
    });
  });
});
