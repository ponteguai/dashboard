import { beforeEach, describe, expect, it, vi } from "vitest";

const adminApi = vi.hoisted(() => ({ overview: vi.fn(), checkIntegration: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && /^NEXT_/.test(error.message)) throw error;
  },
}));
vi.mock("react", async (importOriginal) => ({ ...(await importOriginal<typeof import("react")>()), cache: <T extends (...args: never[]) => unknown>(fn: T) => fn }));
vi.mock("@/lib/api/admin", () => ({ admin: adminApi }));

import { revalidatePath } from "next/cache";
import { ApiError } from "@/lib/api/errors";
import { checkIntegrationAction } from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  adminApi.overview.mockResolvedValue({ tenants: { total: 1 } });
});

describe("checkIntegrationAction", () => {
  it("reports a passing check and refreshes the health page", async () => {
    adminApi.checkIntegration.mockResolvedValue({ integration: "llm", ok: true, detail: "openai/gpt-4o-mini answered in 420 ms", latencyMs: 420, checkedAt: "2026-12-11T12:00:00Z" });
    expect(await checkIntegrationAction("llm")).toMatchObject({ ok: true, message: "Modelo de linguagem (agentes): funcionando (420 ms)." });
    expect(adminApi.checkIntegration).toHaveBeenCalledWith("llm");
    expect(revalidatePath).toHaveBeenCalledWith("/admin/health");
  });

  it("shows the provider's message when the check fails", async () => {
    adminApi.checkIntegration.mockResolvedValue({ integration: "llm", ok: false, detail: "The language model rejected the request: add a credit card", latencyMs: 80, checkedAt: "2026-12-11T12:00:00Z" });
    expect(await checkIntegrationAction("llm")).toMatchObject({ ok: false, error: "Modelo de linguagem (agentes): a verificação falhou.", detail: expect.stringContaining("credit card") });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/health");
  });

  it("explains the once-a-minute limit", async () => {
    adminApi.checkIntegration.mockRejectedValue(new ApiError(429, "rate_limited", "checked moments ago", 42));
    expect(await checkIntegrationAction("evolution")).toMatchObject({ ok: false, error: expect.stringContaining("verificada há pouco") });
  });

  it("refuses integrations without a live check and non-admins", async () => {
    expect(await checkIntegrationAction("stripe")).toMatchObject({ ok: false });
    expect(adminApi.checkIntegration).not.toHaveBeenCalled();
    adminApi.overview.mockRejectedValueOnce(new ApiError(403, "forbidden", "no"));
    await expect(checkIntegrationAction("llm")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
