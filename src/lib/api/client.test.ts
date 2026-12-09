import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getToken = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ getToken }) }));

import { apiFetch, apiFetchPage } from "./client";
import { ApiError } from "./errors";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("apiFetch", () => {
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

  it("sends the bearer token and tenant header, uncached, to /v1", async () => {
    fetchMock.mockResolvedValue(json([{ id: "1" }]));
    const result = await apiFetch<{ id: string }[]>("/orders", { tenantId: "tenant-1", query: { status: "paid", q: "" } });

    expect(result).toEqual([{ id: "1" }]);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/v1/orders?status=paid");
    expect(init.method).toBe("GET");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.headers).toMatchObject({ Authorization: "Bearer clerk-token", "x-tenant-id": "tenant-1", Accept: "application/json" });
    expect(init.body).toBeUndefined();
  });

  it("omits the tenant header when none is given and sends JSON bodies", async () => {
    fetchMock.mockResolvedValue(json({ id: "t" }, 201));
    await apiFetch("/onboarding/tenants", { method: "POST", body: { name: "Acme" } });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).not.toHaveProperty("x-tenant-id");
    expect(init.headers).toMatchObject({ "Content-Type": "application/json" });
    expect(init.body).toBe('{"name":"Acme"}');
  });

  it("returns undefined for 204 responses", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(apiFetch("/stores/x/products/y", { method: "DELETE", tenantId: "t" })).resolves.toBeUndefined();
  });

  it("throws a typed ApiError for error envelopes", async () => {
    fetchMock.mockResolvedValue(json({ error: { code: "plan_limit_reached", message: "Plan limit" } }, 402));
    await expect(apiFetch("/stores", { method: "POST", body: {}, tenantId: "t" })).rejects.toMatchObject({ status: 402, code: "plan_limit_reached", message: "Plan limit" });
  });

  it("fails with 401 without calling the API when there is no session token", async () => {
    getToken.mockResolvedValue(null);
    await expect(apiFetch("/me")).rejects.toMatchObject({ status: 401, code: "unauthenticated" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps network failures and timeouts", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(apiFetch("/me")).rejects.toMatchObject({ status: 0, code: "network_error" });

    fetchMock.mockRejectedValueOnce(Object.assign(new Error("timed out"), { name: "TimeoutError" }));
    await expect(apiFetch("/me")).rejects.toMatchObject({ status: 0, code: "timeout" });
  });

  it("rejects 2xx responses that are not JSON", async () => {
    fetchMock.mockResolvedValue(new Response("<html></html>", { status: 200 }));
    const error = await apiFetch("/me").catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "invalid_response" });
  });

  it("keeps Retry-After on 429/503 answers", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { code: "rate_limited", message: "slow down" } }), { status: 429, headers: { "retry-after": "17" } }));
    await expect(apiFetch("/stores/x/uploads", { method: "POST", tenantId: "t", body: {} })).rejects.toMatchObject({ status: 429, code: "rate_limited", retryAfterSeconds: 17 });

    fetchMock.mockResolvedValue(json({ error: { code: "not_found", message: "no" } }, 404));
    await expect(apiFetch("/orders/x", { tenantId: "t" })).rejects.toMatchObject({ retryAfterSeconds: null });
  });
});

describe("apiFetchPage", () => {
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

  const withTotal = (body: unknown, total: string | null) =>
    new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json", ...(total === null ? {} : { "x-total-count": total }) } });

  it("returns the plain array as items and X-Total-Count as total", async () => {
    fetchMock.mockResolvedValue(withTotal([{ id: "1" }, { id: "2" }], "137"));
    const page = await apiFetchPage<{ id: string }>("/products", { tenantId: "t", query: { q: "cabo", limit: 25, offset: 50 } });

    expect(page).toEqual({ items: [{ id: "1" }, { id: "2" }], total: 137 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/v1/products?q=cabo&limit=25&offset=50");
    expect(init.headers).toMatchObject({ Authorization: "Bearer clerk-token", "x-tenant-id": "t" });
  });

  it("gives total: null when the header is missing or invalid, and a zero total as 0", async () => {
    fetchMock.mockResolvedValueOnce(withTotal([{ id: "1" }], null));
    expect(await apiFetchPage("/orders", { tenantId: "t" })).toEqual({ items: [{ id: "1" }], total: null });
    fetchMock.mockResolvedValueOnce(withTotal([], "junk"));
    expect(await apiFetchPage("/orders", { tenantId: "t" })).toEqual({ items: [], total: null });
    fetchMock.mockResolvedValueOnce(withTotal([], "0"));
    expect(await apiFetchPage("/orders", { tenantId: "t" })).toEqual({ items: [], total: 0 });
  });

  it("never returns a non-array body as items and still throws typed errors", async () => {
    fetchMock.mockResolvedValueOnce(withTotal({ unexpected: true }, "3"));
    expect(await apiFetchPage("/orders", { tenantId: "t" })).toEqual({ items: [], total: 3 });

    fetchMock.mockResolvedValueOnce(json({ error: { code: "forbidden", message: "no" } }, 403));
    await expect(apiFetchPage("/orders", { tenantId: "t" })).rejects.toMatchObject({ status: 403, code: "forbidden" });
  });
});
