import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getToken = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ getToken }) }));

import { aiAccess } from "./ai-access";
import { ApiError } from "./errors";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const TENANT = "22222222-2222-4222-8222-222222222222";
const body = (enabled: boolean, mcp = { available: true, url: "https://api.test/mcp" }) => ({ enabled, updatedAt: enabled ? "2026-12-07T15:00:00.000Z" : null, mcp });

describe("aiAccess API module", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    getToken.mockResolvedValue("clerk-token");
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("API_URL", "http://api.test");
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllEnvs();
  });

  const call = (index = 0) => fetchMock.mock.calls[index] as [string, RequestInit];

  it("GETs /v1/tenants/:id/ai-access with the tenant header", async () => {
    fetchMock.mockResolvedValue(json(body(false)));
    expect(await aiAccess.get(TENANT)).toEqual(body(false));
    expect(call()[0]).toBe(`http://api.test/v1/tenants/${TENANT}/ai-access`);
    expect((call()[1].headers as Record<string, string>)["x-tenant-id"]).toBe(TENANT);
  });

  it("PATCHes { enabled } and returns the saved state", async () => {
    fetchMock.mockResolvedValue(json(body(true)));
    expect((await aiAccess.set(TENANT, true)).enabled).toBe(true);
    expect(call()[1].method).toBe("PATCH");
    expect(JSON.parse(String(call()[1].body))).toEqual({ enabled: true });
  });

  it("understands a platform with the MCP server off", async () => {
    fetchMock.mockResolvedValue(json(body(false, { available: false, url: null as unknown as string })));
    expect((await aiAccess.get(TENANT)).mcp).toEqual({ available: false, url: null });
  });

  it("turns a malformed answer into an ApiError instead of a ZodError", async () => {
    fetchMock.mockImplementation(async () => json({ enabled: "maybe" }));
    const failure = aiAccess.get(TENANT);
    await expect(failure).rejects.toMatchObject({ status: 502, code: "invalid_response" });
    await expect(failure).rejects.toBeInstanceOf(ApiError);
  });

  it("surfaces the API's 403 for non-owners", async () => {
    fetchMock.mockResolvedValue(json({ error: { code: "forbidden", message: "Missing permission: ai_access:manage" } }, 403));
    await expect(aiAccess.get(TENANT)).rejects.toMatchObject({ status: 403, code: "forbidden" });
  });
});
