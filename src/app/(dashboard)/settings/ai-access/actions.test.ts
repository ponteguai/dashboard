import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ set: vi.fn() }));
const session = vi.hoisted(() => ({ permissions: new Set<string>(["ai_access:manage"]) }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => undefined }));
vi.mock("react", async (importOriginal) => ({ ...(await importOriginal<typeof import("react")>()), cache: <T extends (...args: never[]) => unknown>(fn: T) => fn }));
vi.mock("@/lib/api/ai-access", () => ({ aiAccess: api }));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ tenant: { tenantId: "tenant-1" }, can: (permission: string) => session.permissions.has(permission) }),
}));

import { revalidatePath } from "next/cache";
import { ApiError } from "@/lib/api/errors";
import { setAiAccessAction } from "./actions";

const saved = (enabled: boolean) => ({ enabled, updatedAt: "2026-12-07T15:00:00.000Z", mcp: { available: true, url: "https://api.test/mcp" } });

beforeEach(() => {
  vi.clearAllMocks();
  session.permissions = new Set(["ai_access:manage"]);
});

describe("setAiAccessAction", () => {
  it("saves and reports the state the server returned, then refreshes the screens and the menu", async () => {
    api.set.mockResolvedValue(saved(true));
    const result = await setAiAccessAction(true);
    expect(api.set).toHaveBeenCalledWith("tenant-1", true);
    expect(result).toMatchObject({ ok: true, enabled: true, message: "Acesso por IA ligado." });
    expect(revalidatePath).toHaveBeenCalledWith("/settings/ai-access");
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("reports the server's state even when it differs from the request", async () => {
    api.set.mockResolvedValue(saved(false));
    expect(await setAiAccessAction(true)).toMatchObject({ ok: true, enabled: false, message: expect.stringContaining("desligado") });
  });

  it("does not call the API without the owner permission", async () => {
    session.permissions = new Set(["audit:read", "billing:manage"]);
    const result = await setAiAccessAction(true);
    expect(result).toMatchObject({ ok: false, code: "forbidden", error: expect.stringMatching(/Somente o proprietário.*ligar/) });
    expect(api.set).not.toHaveBeenCalled();
  });

  it("maps the API's 403 (the API enforces the owner rule), 409 and suspension per direction", async () => {
    api.set.mockRejectedValueOnce(new ApiError(403, "forbidden", "Missing permission"));
    expect(await setAiAccessAction(false)).toMatchObject({ ok: false, error: expect.stringMatching(/Somente o proprietário.*desligar/) });

    api.set.mockRejectedValueOnce(new ApiError(409, "conflict", "conflict"));
    expect(await setAiAccessAction(true)).toMatchObject({ ok: false, error: expect.stringContaining("ao mesmo tempo") });

    api.set.mockRejectedValueOnce(new ApiError(403, "tenant_suspended", "This account is suspended"));
    expect(await setAiAccessAction(true)).toMatchObject({ ok: false, code: "tenant_suspended", error: expect.stringContaining("suspensa") });
  });

  it("keeps the generic text for other failures and never claims success", async () => {
    api.set.mockRejectedValueOnce(new ApiError(0, "network_error", "Could not reach the API"));
    const result = await setAiAccessAction(true);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("conectar") });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects a value that is not a boolean", async () => {
    expect(await setAiAccessAction("yes" as unknown as boolean)).toMatchObject({ ok: false });
    expect(api.set).not.toHaveBeenCalled();
  });
});
