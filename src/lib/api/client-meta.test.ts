import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getToken = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ getToken }) }));

import { admin } from "./admin";
import { apiFetchMeta, apiFetchRaw } from "./client";
import { orders } from "./orders";
import { audit } from "./audit";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

describe("client helpers for refunds, exports and the back-office", () => {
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

  const headersOf = (call = 0) => (fetchMock.mock.calls[call] as [string, RequestInit])[1].headers as Record<string, string>;
  const urlOf = (call = 0) => (fetchMock.mock.calls[call] as [string, RequestInit])[0];

  it("apiFetchMeta returns the body with the response headers", async () => {
    fetchMock.mockResolvedValue(json({ id: "r" }, 201, { "Idempotent-Replayed": "true" }));
    const { data, headers } = await apiFetchMeta<{ id: string }>("/x", { method: "POST", body: {} });
    expect(data).toEqual({ id: "r" });
    expect(headers.get("idempotent-replayed")).toBe("true");
  });

  it("admin channels sends attention only when asked, and AI usage reads the total from X-Total-Count", async () => {
    fetchMock.mockResolvedValue(json([], 200, { "X-Total-Count": "3" }));
    expect((await admin.channels({ attention: true, limit: 1 })).total).toBe(3);
    expect(urlOf()).toBe("http://api.test/v1/admin/channels?attention=true&limit=1");
    fetchMock.mockResolvedValue(json([]));
    await admin.channels({ attention: false, status: "connected" });
    expect(urlOf(1)).toBe("http://api.test/v1/admin/channels?status=connected");

    const body = { month: "2026-11", periodStart: "", periodEnd: "", unitCostCents: { aiReply: 2, designRun: 30 }, totals: { tenants: 7 }, items: [] };
    fetchMock.mockResolvedValue(json(body, 200, { "X-Total-Count": "7" }));
    const usage = await admin.aiUsage({ month: "2026-11", limit: 25, offset: 0 });
    expect(urlOf(2)).toBe("http://api.test/v1/admin/ai-usage?month=2026-11&limit=25&offset=0");
    expect([usage.month, usage.total, usage.totals.tenants]).toEqual(["2026-11", 7, 7]);
  });

  it("extra headers are sent, but a caller can never override the identity headers", async () => {
    fetchMock.mockResolvedValue(json({}));
    await apiFetchMeta("/x", { tenantId: "t1", headers: { "Idempotency-Key": "k-12345678", Authorization: "Bearer evil", "X-Tenant-Id": "other" } });
    expect(headersOf()).toMatchObject({ "Idempotency-Key": "k-12345678", Authorization: "Bearer clerk-token", "x-tenant-id": "t1" });
    expect(Object.keys(headersOf()).filter((name) => /^x-tenant-id$/i.test(name))).toEqual(["x-tenant-id"]);
  });

  it("apiFetchRaw hands back the upstream response unread, with the requested Accept", async () => {
    fetchMock.mockResolvedValue(new Response("a,b\n1,2\n", { status: 200, headers: { "content-type": "text/csv", "X-Export-Truncated": "true" } }));
    const response = await apiFetchRaw("/audit-logs/export", { tenantId: "t1", accept: "text/csv" });
    expect(headersOf().Accept).toBe("text/csv");
    expect(response.headers.get("x-export-truncated")).toBe("true");
    expect(await response.text()).toBe("a,b\n1,2\n");
  });

  it("apiFetchRaw maps errors like every other call", async () => {
    fetchMock.mockResolvedValue(json({ error: { code: "forbidden", message: "no" } }, 403));
    await expect(apiFetchRaw("/audit-logs/export", { tenantId: "t1" })).rejects.toMatchObject({ status: 403, code: "forbidden" });
    fetchMock.mockResolvedValue(new Response("busy", { status: 429, headers: { "Retry-After": "7" } }));
    await expect(apiFetchRaw("/x")).rejects.toMatchObject({ status: 429, retryAfterSeconds: 7 });
  });

  it("createRefund sends the Idempotency-Key and reports a replay", async () => {
    const refund = { id: "r1", orderId: "o1", amountCents: 500, status: "succeeded", source: "manual" };
    fetchMock.mockResolvedValueOnce(json(refund, 201));
    expect(await orders.createRefund("t1", "o1", { amountCents: 500, reason: "fraud", manual: true }, "refund-key-12345")).toEqual({ refund, replayed: false });
    expect(urlOf()).toBe("http://api.test/v1/orders/o1/refunds");
    expect(headersOf()).toMatchObject({ "Idempotency-Key": "refund-key-12345", "x-tenant-id": "t1" });
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].body).toBe(JSON.stringify({ amountCents: 500, reason: "fraud", manual: true }));

    fetchMock.mockResolvedValueOnce(json(refund, 201, { "Idempotent-Replayed": "true" }));
    expect((await orders.createRefund("t1", "o1", { amountCents: 500, reason: "fraud", manual: true }, "refund-key-12345")).replayed).toBe(true);
  });

  it("announcements: creates with the Idempotency-Key, sends the confirmed count and reports a replay", async () => {
    const announcement = { id: "a1", status: "draft" };
    fetchMock.mockImplementationOnce(async () => json(announcement, 201));
    await admin.createAnnouncement({ subject: "Manutenção", body: "Domingo", audience: "all_active" }, "announcement-key-1");
    expect(urlOf()).toBe("http://api.test/v1/admin/announcements");
    expect(headersOf()).toMatchObject({ "Idempotency-Key": "announcement-key-1" });
    expect(headersOf()).not.toHaveProperty("x-tenant-id");

    fetchMock.mockImplementationOnce(async () => json({ ...announcement, status: "sending" }, 200));
    expect(await admin.sendAnnouncement("a1", 12)).toEqual({ announcement: { ...announcement, status: "sending" }, replayed: false });
    expect(urlOf(1)).toBe("http://api.test/v1/admin/announcements/a1/send");
    expect((fetchMock.mock.calls[1] as [string, RequestInit])[1].body).toBe('{"expectedRecipients":12}');

    fetchMock.mockImplementationOnce(async () => json({ ...announcement, status: "sent" }, 200, { "Idempotent-Replayed": "true" }));
    expect((await admin.sendAnnouncement("a1", 12)).replayed).toBe(true);
  });
  it("lists the refund queue with the total and resolves with a replay flag, never sending a tenant header", async () => {
    fetchMock.mockImplementation(async () => json([{ id: "r1", resolvable: true }], 200, { "X-Total-Count": "3" }));
    expect(await admin.refunds({ status: "pending", limit: 26, offset: 0 })).toEqual({ items: [{ id: "r1", resolvable: true }], total: 3 });
    expect(urlOf()).toBe("http://api.test/v1/admin/refunds?status=pending&limit=26&offset=0");
    expect(headersOf()).not.toHaveProperty("x-tenant-id");

    const refund = { id: "r1", tenantId: "t1", amountCents: 500, status: "succeeded" };
    fetchMock.mockImplementationOnce(async () => json(refund, 200));
    expect(await admin.resolveRefund("r1", { outcome: "succeeded", note: "Conferi" })).toEqual({ refund, replayed: false });
    expect(urlOf(1)).toBe("http://api.test/v1/admin/refunds/r1/resolve");
    expect((fetchMock.mock.calls[1] as [string, RequestInit])[1].body).toBe('{"outcome":"succeeded","note":"Conferi"}');
    expect(headersOf(1)).not.toHaveProperty("x-tenant-id");

    fetchMock.mockImplementationOnce(async () => json(refund, 200, { "Idempotent-Replayed": "true" }));
    expect((await admin.resolveRefund("r1", { outcome: "succeeded", note: "Conferi" })).replayed).toBe(true);
  });

  it("the back-office never sends a tenant header, and the audit list carries the total", async () => {
    fetchMock.mockImplementation(async () => json([{ id: "a" }], 200, { "X-Total-Count": "42" }));
    expect(await admin.tenants({ q: "acme", status: "suspended", limit: 20, offset: 40 })).toEqual({ items: [{ id: "a" }], total: 42 });
    expect(urlOf()).toBe("http://api.test/v1/admin/tenants?q=acme&status=suspended&limit=20&offset=40");
    expect(headersOf()).not.toHaveProperty("x-tenant-id");

    await admin.suspend("t9", "Chargeback");
    expect(urlOf(1)).toBe("http://api.test/v1/admin/tenants/t9/suspend");
    expect((fetchMock.mock.calls[1] as [string, RequestInit])[1].body).toBe('{"reason":"Chargeback"}');
    expect(headersOf(1)).not.toHaveProperty("x-tenant-id");

    expect(await audit.list("t1", { action: "order.", limit: 20 })).toMatchObject({ total: 42 });
    expect(urlOf(2)).toBe("http://api.test/v1/audit-logs?action=order.&limit=20");
    expect(headersOf(2)).toMatchObject({ "x-tenant-id": "t1" });
  });
});
