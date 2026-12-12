import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getToken = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ getToken }) }));

import { dashboard } from "./account";
import { admin } from "./admin";
import { isApiError } from "./errors";
import { countOf, credentialModeOf, paymentsModeOf, testFlagOf } from "./normalize";
import { orders } from "./orders";
import { products } from "./products";
import { stores } from "./stores";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

describe("test mode field readers", () => {
  it("treat an absent field (older API) as 'no test mode'", () => {
    expect(paymentsModeOf(undefined)).toBe("none");
    expect(testFlagOf(undefined)).toBe(false);
    expect(countOf(undefined, "testOrders")).toBe(0);
    expect(credentialModeOf(undefined)).toBeNull();
    expect(credentialModeOf(null)).toBeNull();
  });

  it("pass valid values through", () => {
    expect(paymentsModeOf("test")).toBe("test");
    expect(paymentsModeOf("live")).toBe("live");
    expect(paymentsModeOf("none")).toBe("none");
    expect(credentialModeOf("live")).toBe("live");
    expect(testFlagOf(true)).toBe(true);
    expect(testFlagOf(false)).toBe(false);
    expect(countOf(7, "testOrders")).toBe(7);
  });

  it("do not hide a real contract break: present-but-wrong values throw invalid_response", () => {
    const code = (run: () => unknown) => {
      try {
        run();
      } catch (error) {
        return isApiError(error) ? error.code : "other";
      }
      return "no error";
    };
    expect(code(() => paymentsModeOf("sandbox"))).toBe("invalid_response");
    expect(code(() => paymentsModeOf(null))).toBe("invalid_response");
    expect(code(() => credentialModeOf("none"))).toBe("invalid_response");
    expect(code(() => testFlagOf("false"))).toBe("invalid_response");
    expect(code(() => testFlagOf(null))).toBe("invalid_response");
    expect(code(() => countOf(-1, "testOrders"))).toBe("invalid_response");
    expect(code(() => countOf(1.5, "testOrders"))).toBe("invalid_response");
    expect(code(() => countOf(null, "testOrders"))).toBe("invalid_response");
  });
});

describe("API modules and the test mode fields", () => {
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

  const urlOf = (call = 0) => new URL((fetchMock.mock.calls[call] as [string, RequestInit])[0]);

  const row = (over: Record<string, unknown> = {}) => ({
    id: "o1",
    storeId: "s",
    storeName: "Loja",
    customerId: "c",
    customerName: "Ana",
    status: "paid",
    totalCents: 1000,
    refundedCents: 0,
    paidAt: null,
    createdAt: "2026-12-07T14:00:00.000Z",
    ...over,
  });

  it("orders.list sends ?test= only for exclude/only, keeps the total and reads isTest", async () => {
    fetchMock.mockResolvedValueOnce(json([row({ isTest: true }), row({ id: "o2", isTest: false })], 200, { "X-Total-Count": "42" }));
    const page = await orders.list("t1", { test: "only", q: "ana", limit: 26, offset: 25 });
    expect(urlOf().searchParams.get("test")).toBe("only");
    expect(urlOf().searchParams.get("q")).toBe("ana");
    expect(urlOf().searchParams.get("offset")).toBe("25");
    expect(page.total).toBe(42);
    expect(page.items.map((order) => order.isTest)).toEqual([true, false]);

    fetchMock.mockResolvedValueOnce(json([]));
    await orders.list("t1", {});
    expect(urlOf(1).searchParams.has("test")).toBe(false);
  });

  it("orders from an API that predates test mode are live", async () => {
    fetchMock.mockResolvedValueOnce(json([row()]));
    expect((await orders.list("t1")).items[0]!.isTest).toBe(false);
    fetchMock.mockResolvedValueOnce(json({ ...row(), items: [], shipments: [] }));
    expect((await orders.get("t1", "o1")).isTest).toBe(false);
  });

  it("a malformed flag is an error, not a silent 'live'", async () => {
    fetchMock.mockResolvedValue(json([row({ isTest: "yes" })]));
    await expect(orders.list("t1")).rejects.toMatchObject({ status: 502, code: "invalid_response" });
  });

  const storeBody = (over: Record<string, unknown> = {}) => ({ id: "s1", name: "Loja", slug: "loja", status: "active", ...over });

  const productBody = (over: Record<string, unknown> = {}) => ({ id: "p1", sku: "P1", name: "Perfume", description: null, retailPriceCents: 100, ...over });

  it("products.list sends brand and repeated tag filters and reads brand/tags (absent on an older API)", async () => {
    fetchMock.mockResolvedValueOnce(json([productBody({ brand: "Dior", tags: ["masculino"] }), productBody({ id: "p2" })], 200, { "X-Total-Count": "2" }));
    const page = await products.list("t1", { brand: "dior", tags: ["masculino", "amadeirado"], q: "" });
    expect(urlOf().searchParams.get("brand")).toBe("dior");
    expect(urlOf().searchParams.getAll("tag")).toEqual(["masculino", "amadeirado"]);
    expect(urlOf().searchParams.has("q")).toBe(false);
    expect(page.items.map(({ brand, tags }) => ({ brand, tags }))).toEqual([
      { brand: "Dior", tags: ["masculino"] },
      { brand: null, tags: [] },
    ]);

    fetchMock.mockResolvedValueOnce(json(productBody({ tags: "masculino" })));
    await expect(products.get("t1", "p1")).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("facets come from /products/facets; an API without the route just gives no suggestions", async () => {
    const facets = { brands: [{ name: "Dior", productCount: 3 }], tags: [{ name: "masculino", productCount: 2 }] };
    fetchMock.mockResolvedValueOnce(json(facets));
    expect(await products.facetsOrEmpty("t1")).toEqual(facets);
    expect(urlOf().pathname).toBe("/v1/products/facets");

    fetchMock.mockResolvedValueOnce(json({ error: { code: "validation_error", message: "productId must be a UUID" } }, 400));
    expect(await products.facetsOrEmpty("t1")).toEqual({ brands: [], tags: [] });
    fetchMock.mockResolvedValueOnce(json({ error: { code: "forbidden", message: "nope" } }, 403));
    await expect(products.facetsOrEmpty("t1")).rejects.toMatchObject({ status: 403 });
  });

  it("stores carry paymentsMode; absent means none; junk is rejected", async () => {
    fetchMock.mockResolvedValueOnce(json([storeBody({ paymentsMode: "test" }), storeBody({ id: "s2" })]));
    expect((await stores.list("t1")).map((store) => store.paymentsMode)).toEqual(["test", "none"]);
    fetchMock.mockResolvedValueOnce(json(storeBody({ paymentsMode: "sandbox" })));
    await expect(stores.get("t1", "s1")).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("credentials expose the mode (null while not configured) and never a key", async () => {
    fetchMock.mockResolvedValueOnce(json({ configured: false, provider: "pagarme", mode: null, publicKey: null, webhookUsername: null, updatedAt: null }));
    expect((await stores.getPaymentCredentials("t1", "s1")).mode).toBeNull();
    fetchMock.mockResolvedValueOnce(json({ configured: true, provider: "pagarme", mode: "test", publicKey: "pk_test_x", webhookUsername: "wh_1", updatedAt: "2026-12-07T14:00:00.000Z" }));
    expect((await stores.getPaymentCredentials("t1", "s1")).mode).toBe("test");
    fetchMock.mockResolvedValueOnce(json({ storeId: "s1", provider: "pagarme", mode: "live", publicKey: null, webhookUsername: "wh_2", webhookPassword: "p".repeat(24), webhookUrl: null, updatedAt: "2026-12-07T14:00:00.000Z" }));
    expect((await stores.savePaymentCredentials("t1", "s1", { secretKey: "sk_live_abcdefgh" })).mode).toBe("live");
    // an older API
    fetchMock.mockResolvedValueOnce(json({ storeId: "s1", provider: "pagarme", publicKey: null, webhookUsername: "wh_2", webhookPassword: "p".repeat(24), webhookUrl: null, updatedAt: "2026-12-07T14:00:00.000Z" }));
    expect((await stores.savePaymentCredentials("t1", "s1", { secretKey: "sk_live_abcdefgh" })).mode).toBeNull();
  });

  it("the dashboard summary and the back-office read the new counts, defaulting to 0 only when absent", async () => {
    const summary = { orders: { byStatus: { pending_payment: 0, paid: 1, in_fulfillment: 0, completed: 0, cancelled: 0 }, awaitingShipment: 1 }, revenue: { todayCents: 0, monthCents: 0, previousMonthCents: 0 }, pendingOrderRequests: 0, conversationsWithStaff: 0 };
    fetchMock.mockResolvedValueOnce(json({ ...summary, orders: { ...summary.orders, testOrders: 3 } }));
    expect((await dashboard.summary("t1")).orders.testOrders).toBe(3);
    fetchMock.mockResolvedValueOnce(json(summary));
    expect((await dashboard.summary("t1")).orders.testOrders).toBe(0);

    const overview = { generatedAt: "x", orders: { last24h: 1, last7d: 2 } };
    fetchMock.mockResolvedValueOnce(json({ ...overview, orders: { ...overview.orders, testLast7d: 5 } }));
    expect((await admin.overview()).orders).toEqual({ last24h: 1, last7d: 2, testLast7d: 5 });
    fetchMock.mockResolvedValueOnce(json(overview));
    expect((await admin.overview()).orders.testLast7d).toBe(0);

    const detail = { tenant: { id: "t" }, plan: { key: "free", name: "Free" }, subscription: null, stores: [{ id: "s", name: "L", slug: "l", status: "active", createdAt: "x", paymentsMode: "test", testOrders: 4, domains: [] }, { id: "s2", name: "M", slug: "m", status: "active", createdAt: "x", domains: [] }], testOrders: 4 };
    fetchMock.mockResolvedValueOnce(json(detail));
    const normalized = await admin.tenant("t");
    expect(normalized.testOrders).toBe(4);
    expect(normalized.stores.map((store) => [store.paymentsMode, store.testOrders])).toEqual([["test", 4], ["none", 0]]);
  });

  it("the tenant detail reads the plan source and grant, inferring them on an API before plan grants", async () => {
    const base = { tenant: { id: "t" }, stores: [], testOrders: 0 };
    fetchMock.mockResolvedValueOnce(json({ ...base, plan: { key: "pro", name: "Pro" }, subscription: { status: "active", planKey: "pro", currentPeriodEnd: null, cancelAtPeriodEnd: false } }));
    expect(await admin.tenant("t")).toMatchObject({ plan: { key: "pro", source: "subscription" }, planGrant: null });
    fetchMock.mockResolvedValueOnce(json({ ...base, plan: { key: "free", name: "Free" }, subscription: null }));
    expect((await admin.tenant("t")).plan.source).toBe("default");

    const planGrant = { id: "g1", planKey: "pro", planName: "Pro", reason: "Parceria", grantedBy: "user_1", startsAt: "x", expiresAt: null, createdAt: "x" };
    fetchMock.mockResolvedValueOnce(json({ ...base, plan: { key: "pro", name: "Pro", source: "grant" }, planGrant, subscription: null }));
    expect(await admin.tenant("t")).toMatchObject({ plan: { source: "grant" }, planGrant });
    fetchMock.mockResolvedValueOnce(json({ ...base, plan: { key: "pro", name: "Pro", source: "gift" }, subscription: null }));
    await expect(admin.tenant("t")).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("plan grants: read, grant (expiry optional) and revoke through /admin/tenants/:id/plan-grant", async () => {
    fetchMock.mockResolvedValueOnce(json({ active: null, history: [] }));
    expect(await admin.planGrants("t1")).toEqual({ active: null, history: [] });
    expect(urlOf().pathname).toBe("/v1/admin/tenants/t1/plan-grant");

    fetchMock.mockResolvedValueOnce(json({ id: "g1" }, 201));
    await admin.grantPlan("t1", { planKey: "pro", reason: "Parceria", expiresAt: "2026-12-31T23:59:59-03:00" });
    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect([urlOf(1).pathname, init.method, JSON.parse(String(init.body))]).toEqual(["/v1/admin/tenants/t1/plan-grant", "POST", { planKey: "pro", reason: "Parceria", expiresAt: "2026-12-31T23:59:59-03:00" }]);

    fetchMock.mockResolvedValueOnce(json({ id: "g1" }));
    await admin.revokePlanGrant("t1");
    expect([urlOf(2).pathname, (fetchMock.mock.calls[2] as [string, RequestInit])[1].method]).toEqual(["/v1/admin/tenants/t1/plan-grant/revoke", "POST"]);
  });
});
