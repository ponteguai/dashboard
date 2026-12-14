import { beforeEach, describe, expect, it, vi } from "vitest";

const adminApi = vi.hoisted(() => ({ overview: vi.fn(), suspend: vi.fn(), unsuspend: vi.fn(), retryAiJob: vi.fn(), resolveRefund: vi.fn() }));
const orders = vi.hoisted(() => ({ createRefund: vi.fn(), addShipmentEvent: vi.fn() }));
const session = vi.hoisted(() => ({ permissions: new Set<string>(["orders:refund", "orders:write"]), tenantId: "tenant-1" }));
const audit = vi.hoisted(() => ({ exportCsv: vi.fn() }));
const customersApi = vi.hoisted(() => ({ erase: vi.fn(), exportData: vi.fn() }));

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
vi.mock("@/lib/api/orders", () => ({ orders }));
vi.mock("@/lib/api/audit", () => ({ audit }));
vi.mock("@/lib/api/customers", () => ({ customers: customersApi }));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ tenant: { tenantId: session.tenantId }, can: (permission: string) => session.permissions.has(permission) }),
}));

import { ApiError } from "@/lib/api/errors";
import { createRefundAction } from "@/app/(dashboard)/orders/refund-actions";
import { retryAiJobAction, setTenantSuspensionAction } from "@/app/admin/actions";
import { resolveRefundAction } from "@/app/admin/refund-actions";
import { GET as exportActivity } from "@/app/(dashboard)/activity/export/route";
import { eraseCustomerAction } from "@/app/(dashboard)/customers/actions";
import { GET as exportCustomer } from "@/app/(dashboard)/customers/[id]/export/route";
import { revalidatePath } from "next/cache";
import { isPlatformAdmin, requireAdmin } from "./admin";
import { NextRequest } from "next/server";

const ORDER = "11111111-1111-4111-8111-111111111111";
const TENANT = "22222222-2222-4222-8222-222222222222";
const CUSTOMER = "44444444-4444-4444-8444-444444444444";
const KEY = "refund-key-12345678";

beforeEach(() => {
  vi.clearAllMocks();
  session.permissions = new Set(["orders:refund", "orders:write", "audit:read"]);
});

describe("requireAdmin", () => {
  it("lets an admin through", async () => {
    adminApi.overview.mockResolvedValue({ tenants: { total: 1 } });
    await expect(requireAdmin()).resolves.toEqual({ tenants: { total: 1 } });
  });

  it("answers the plain 404 page to anyone the API does not accept as an admin", async () => {
    for (const status of [401, 403, 404]) {
      adminApi.overview.mockRejectedValueOnce(new ApiError(status, "x", "m"));
      await expect(requireAdmin()).rejects.toThrow("NEXT_NOT_FOUND");
    }
  });

  it("does not mistake an outage for 'not an admin'", async () => {
    adminApi.overview.mockRejectedValueOnce(new ApiError(500, "internal_error", "boom"));
    await expect(requireAdmin()).rejects.toMatchObject({ status: 500 });
  });
});

describe("isPlatformAdmin (navigation link)", () => {
  it("remembers a verdict per user for a while; failures hide the link and are not remembered", async () => {
    adminApi.overview.mockRejectedValueOnce(new ApiError(403, "forbidden", "no"));
    expect(await isPlatformAdmin("user-a")).toBe(false);
    expect(await isPlatformAdmin("user-a")).toBe(false);
    expect(adminApi.overview).toHaveBeenCalledTimes(1);

    adminApi.overview.mockResolvedValueOnce({});
    expect(await isPlatformAdmin("user-b")).toBe(true);
    expect(await isPlatformAdmin("user-b")).toBe(true);
    expect(adminApi.overview).toHaveBeenCalledTimes(2);

    adminApi.overview.mockRejectedValueOnce(new ApiError(500, "internal_error", "boom"));
    expect(await isPlatformAdmin("user-c")).toBe(false);
    adminApi.overview.mockResolvedValueOnce({});
    expect(await isPlatformAdmin("user-c")).toBe(true);
  });
});

describe("admin actions", () => {
  it("re-check the gate on the server: a non-admin never reaches the API call", async () => {
    adminApi.overview.mockRejectedValue(new ApiError(403, "forbidden", "no"));
    await expect(setTenantSuspensionAction(TENANT, true, "Chargeback")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(retryAiJobAction(TENANT)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(adminApi.suspend).not.toHaveBeenCalled();
    expect(adminApi.retryAiJob).not.toHaveBeenCalled();
  });

  it("suspends and reinstates with a trimmed reason, and rejects bad input before calling the API", async () => {
    adminApi.overview.mockResolvedValue({});
    adminApi.suspend.mockResolvedValue({ id: TENANT, status: "suspended" });
    adminApi.unsuspend.mockResolvedValue({ id: TENANT, status: "active" });

    expect(await setTenantSuspensionAction(TENANT, true, "  Chargeback   em disputa ")).toMatchObject({ ok: true, status: "suspended" });
    expect(adminApi.suspend).toHaveBeenCalledWith(TENANT, "Chargeback em disputa");
    expect(await setTenantSuspensionAction(TENANT, false, "Regularizado")).toMatchObject({ ok: true, status: "active" });
    expect(adminApi.unsuspend).toHaveBeenCalledWith(TENANT, "Regularizado");

    expect(await setTenantSuspensionAction(TENANT, true, " ab ")).toMatchObject({ ok: false, fieldErrors: { reason: expect.any(String) } });
    expect(await setTenantSuspensionAction("not-a-uuid", true, "Chargeback")).toMatchObject({ ok: false });
    expect(adminApi.suspend).toHaveBeenCalledTimes(1);
  });

  it("says what a 409 means for each direction", async () => {
    adminApi.overview.mockResolvedValue({});
    adminApi.suspend.mockRejectedValue(new ApiError(409, "conflict", "already suspended"));
    adminApi.unsuspend.mockRejectedValue(new ApiError(409, "conflict", "the tenant is not suspended"));
    expect(await setTenantSuspensionAction(TENANT, true, "Chargeback")).toMatchObject({ ok: false, error: "Esta empresa já está suspensa." });
    expect(await setTenantSuspensionAction(TENANT, false, "Regularizado")).toMatchObject({ ok: false, error: "Esta empresa não está suspensa." });
  });

  it("re-queues an AI job and maps a queued conversation", async () => {
    adminApi.overview.mockResolvedValue({});
    adminApi.retryAiJob.mockResolvedValueOnce({});
    expect(await retryAiJobAction(TENANT)).toMatchObject({ ok: true });
    adminApi.retryAiJob.mockRejectedValueOnce(new ApiError(409, "conflict", "conversation already has a queued job"));
    expect(await retryAiJobAction(TENANT)).toMatchObject({ ok: false, error: expect.stringMatching(/na fila/) });
    expect(await retryAiJobAction("nope")).toMatchObject({ ok: false });
  });
});

describe("resolveRefundAction", () => {
  const REFUND = "33333333-3333-4333-8333-333333333333";
  const resolved = (status: "succeeded" | "failed", replayed = false) => ({ refund: { id: REFUND, tenantId: TENANT, amountCents: 2500, status }, replayed });

  it("re-checks the admin gate: a non-admin never reaches the API call", async () => {
    adminApi.overview.mockRejectedValue(new ApiError(403, "forbidden", "no"));
    await expect(resolveRefundAction(REFUND, "succeeded", "Conferi no painel")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(adminApi.resolveRefund).not.toHaveBeenCalled();
  });

  it("sends the outcome and the trimmed note, and words the result", async () => {
    adminApi.overview.mockResolvedValue({});
    adminApi.resolveRefund.mockResolvedValueOnce(resolved("succeeded"));
    expect(await resolveRefundAction(REFUND, "succeeded", "  Conferi   no painel ")).toMatchObject({ ok: true, replayed: false, message: expect.stringMatching(/concluído/) });
    expect(adminApi.resolveRefund).toHaveBeenCalledWith(REFUND, { outcome: "succeeded", note: "Conferi no painel" });
    adminApi.resolveRefund.mockResolvedValueOnce(resolved("failed", true));
    expect(await resolveRefundAction(REFUND, "failed", "Não consta no Pagar.me")).toMatchObject({ ok: true, replayed: true, message: expect.stringMatching(/nada mudou/) });
  });

  it("validates before calling the API", async () => {
    adminApi.overview.mockResolvedValue({});
    expect(await resolveRefundAction(REFUND, "succeeded", "ab")).toMatchObject({ ok: false, fieldErrors: { note: expect.any(String) } });
    expect(await resolveRefundAction("nope", "succeeded", "Conferi")).toMatchObject({ ok: false });
    expect(await resolveRefundAction(REFUND, "maybe" as never, "Conferi")).toMatchObject({ ok: false });
    expect(adminApi.resolveRefund).not.toHaveBeenCalled();
  });

  it("maps a refund that already finished (409), one that is too young (422) and a missing one (404)", async () => {
    adminApi.overview.mockResolvedValue({});
    adminApi.resolveRefund.mockRejectedValueOnce(new ApiError(409, "conflict", "the refund already failed: a finished refund is never changed"));
    expect(await resolveRefundAction(REFUND, "succeeded", "Conferi")).toMatchObject({ ok: false, code: "conflict", error: expect.stringMatching(/já foi finalizado/) });
    adminApi.resolveRefund.mockRejectedValueOnce(new ApiError(422, "business_rule_violation", "the refund is not stuck yet: wait at least 15 minutes after it was requested for the gateway to confirm it"));
    expect(await resolveRefundAction(REFUND, "succeeded", "Conferi")).toMatchObject({ ok: false, code: "business_rule_violation", error: expect.stringMatching(/15 minutos/) });
    adminApi.resolveRefund.mockRejectedValueOnce(new ApiError(404, "not_found", "Refund not found"));
    expect(await resolveRefundAction(REFUND, "succeeded", "Conferi")).toMatchObject({ ok: false, code: "not_found" });
  });
});

describe("createRefundAction", () => {
  const input = { orderId: ORDER, idempotencyKey: KEY, amountCents: 2500, reason: "fraud" as const, manual: false };

  it("needs orders:refund: other roles never reach the API", async () => {
    session.permissions = new Set(["orders:write"]);
    expect(await createRefundAction(input)).toMatchObject({ ok: false, code: "forbidden" });
    expect(orders.createRefund).not.toHaveBeenCalled();
  });

  it("passes the key and the body through; the note is only sent when filled", async () => {
    orders.createRefund.mockResolvedValue({ refund: { id: "r", amountCents: 2500, status: "succeeded", source: "gateway" }, replayed: false });
    const result = await createRefundAction({ ...input, note: "   " });
    expect(orders.createRefund).toHaveBeenCalledWith("tenant-1", ORDER, { amountCents: 2500, reason: "fraud", manual: false }, KEY);
    expect(result).toMatchObject({ ok: true, replayed: false, message: expect.stringMatching(/concluído/) });

    await createRefundAction({ ...input, note: "Cliente ligou" });
    expect(orders.createRefund).toHaveBeenLastCalledWith("tenant-1", ORDER, { amountCents: 2500, reason: "fraud", manual: false, note: "Cliente ligou" }, KEY);
  });

  it("words pending, manual and replayed results differently", async () => {
    orders.createRefund.mockResolvedValueOnce({ refund: { id: "r", amountCents: 2500, status: "pending", source: "gateway" }, replayed: false });
    expect(await createRefundAction(input)).toMatchObject({ message: expect.stringMatching(/Aguardando/) });
    orders.createRefund.mockResolvedValueOnce({ refund: { id: "r", amountCents: 2500, status: "succeeded", source: "manual" }, replayed: false });
    expect(await createRefundAction({ ...input, manual: true })).toMatchObject({ message: expect.stringMatching(/manual/) });
    orders.createRefund.mockResolvedValueOnce({ refund: { id: "r", amountCents: 2500, status: "succeeded", source: "gateway" }, replayed: true });
    expect(await createRefundAction(input)).toMatchObject({ replayed: true, message: expect.stringMatching(/nada foi reembolsado de novo/) });
  });

  it("validates before calling the API", async () => {
    for (const bad of [{ amountCents: 0 }, { amountCents: 1.5 }, { idempotencyKey: "short" }, { orderId: "x" }, { reason: "because" as never }]) {
      expect(await createRefundAction({ ...input, ...bad })).toMatchObject({ ok: false });
    }
    expect(await createRefundAction({ ...input, note: "x".repeat(501) })).toMatchObject({ ok: false, fieldErrors: { note: expect.any(String) } });
    expect(orders.createRefund).not.toHaveBeenCalled();
  });

  it("maps refund_not_supported, a key clash and an over-refund with their codes", async () => {
    orders.createRefund.mockRejectedValueOnce(new ApiError(422, "refund_not_supported", "boleto"));
    expect(await createRefundAction(input)).toMatchObject({ ok: false, code: "refund_not_supported", error: expect.stringMatching(/reembolso manual/) });
    orders.createRefund.mockRejectedValueOnce(new ApiError(409, "conflict", "this Idempotency-Key was already used for a different refund"));
    expect(await createRefundAction(input)).toMatchObject({ ok: false, code: "conflict", error: expect.stringMatching(/outros dados/) });
    orders.createRefund.mockRejectedValueOnce(new ApiError(403, "tenant_suspended", "This account is suspended. Contact support."));
    expect(await createRefundAction(input)).toMatchObject({ ok: false, code: "tenant_suspended" });
  });
});

describe("activity export route", () => {
  const request = (query = "") => new NextRequest(`http://localhost:3000/activity/export${query}`);

  it("is forbidden without audit:read and never calls the API", async () => {
    session.permissions = new Set(["read"]);
    const response = await exportActivity(request());
    expect(response.status).toBe(403);
    expect(audit.exportCsv).not.toHaveBeenCalled();
  });

  it("streams the CSV with sanitized filters, no caching, and forwards the truncation warning", async () => {
    audit.exportCsv.mockResolvedValue(new Response("id,action\n1,order.paid\n", { headers: { "content-type": "text/csv", "X-Export-Truncated": "true", "Set-Cookie": "leak=1" } }));
    const response = await exportActivity(request("?action=Order.&from=2026-12-07&actorType=root&entityId=a%20b"));
    expect(audit.exportCsv).toHaveBeenCalledWith("tenant-1", { action: "order.", from: "2026-12-07T03:00:00.000Z" });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="[^"]+\.csv"$/);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-export-truncated")).toBe("true");
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(await response.text()).toBe("id,action\n1,order.paid\n");
  });

  it("maps API failures to JSON errors in pt-BR", async () => {
    audit.exportCsv.mockRejectedValueOnce(new ApiError(429, "rate_limited", "slow down"));
    const limited = await exportActivity(request());
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ error: expect.any(String) });
    audit.exportCsv.mockRejectedValueOnce(new Error("socket hang up"));
    expect((await exportActivity(request())).status).toBe(500);
    audit.exportCsv.mockRejectedValueOnce(new ApiError(0, "network_error", "Could not reach the API"));
    expect((await exportActivity(request())).status).toBe(502);
  });
});

describe("eraseCustomerAction (LGPD)", () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    return data;
  };

  beforeEach(() => {
    session.permissions = new Set(["read", "privacy:manage"]);
  });

  it("needs privacy:manage: other roles never reach the API", async () => {
    session.permissions = new Set(["read", "customers:write"]);
    expect(await eraseCustomerAction(null, form({ customerId: CUSTOMER, confirmName: "Maria Souza" }))).toMatchObject({ ok: false, code: "forbidden" });
    expect(customersApi.erase).not.toHaveBeenCalled();
  });

  it("sends the trimmed name, refreshes the customer's screens and confirms", async () => {
    customersApi.erase.mockResolvedValue({ customerId: CUSTOMER, erasedAt: "2026-12-12T12:00:00.000Z", erased: { orders: 1, shipments: 0, orderRequests: 0, conversations: 1, messages: 4 } });
    const result = await eraseCustomerAction(null, form({ customerId: CUSTOMER, confirmName: "  Maria Souza " }));
    expect(result).toMatchObject({ ok: true, message: expect.stringMatching(/removidos/) });
    expect(customersApi.erase).toHaveBeenCalledWith("tenant-1", CUSTOMER, "Maria Souza");
    expect(revalidatePath).toHaveBeenCalledWith(`/customers/${CUSTOMER}`);
    expect(revalidatePath).toHaveBeenCalledWith("/customers");
  });

  it("validates before calling the API", async () => {
    expect(await eraseCustomerAction(null, form({ customerId: CUSTOMER, confirmName: "   " }))).toMatchObject({ ok: false, fieldErrors: { confirmName: expect.any(String) } });
    expect(await eraseCustomerAction(null, form({ customerId: "nope", confirmName: "Maria" }))).toMatchObject({ ok: false, fieldErrors: { customerId: expect.any(String) } });
    expect(customersApi.erase).not.toHaveBeenCalled();
  });

  it("explains a wrong name, orders in progress and data already erased in pt-BR", async () => {
    customersApi.erase.mockRejectedValueOnce(new ApiError(400, "validation_error", "confirmName does not match the name of the customer"));
    expect(await eraseCustomerAction(null, form({ customerId: CUSTOMER, confirmName: "Maria" }))).toMatchObject({ ok: false, error: "O nome digitado não é exatamente o nome do cliente." });
    customersApi.erase.mockRejectedValueOnce(new ApiError(422, "business_rule_violation", "the customer has 2 order(s) in progress: complete or cancel them before erasing the data"));
    expect(await eraseCustomerAction(null, form({ customerId: CUSTOMER, confirmName: "Maria Souza" }))).toMatchObject({ ok: false, code: "business_rule_violation", error: expect.stringMatching(/2 pedidos em andamento/) });
    customersApi.erase.mockRejectedValueOnce(new ApiError(422, "business_rule_violation", "the personal data of this customer was already erased"));
    expect(await eraseCustomerAction(null, form({ customerId: CUSTOMER, confirmName: "Maria Souza" }))).toMatchObject({ ok: false, error: "Os dados pessoais deste cliente já foram removidos." });
  });
});

describe("customer data export route (LGPD)", () => {
  const call = (id = CUSTOMER) => exportCustomer(new NextRequest(`http://localhost:3000/customers/${id}/export`), { params: Promise.resolve({ id }) });

  beforeEach(() => {
    session.permissions = new Set(["read", "privacy:manage"]);
  });

  it("is forbidden without privacy:manage and never calls the API", async () => {
    session.permissions = new Set(["read", "customers:write", "audit:read"]);
    const response = await call();
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: expect.stringMatching(/permissão/) });
    expect(customersApi.exportData).not.toHaveBeenCalled();
  });

  it("rejects an id that is not a uuid without calling the API", async () => {
    expect((await call("../admin")).status).toBe(404);
    expect(customersApi.exportData).not.toHaveBeenCalled();
  });

  it("streams the JSON as an attachment of the session's tenant, never cached", async () => {
    customersApi.exportData.mockResolvedValue(new Response('{"customer":{"name":"Maria"}}', { headers: { "content-type": "application/json", "Set-Cookie": "leak=1" } }));
    const response = await call();
    expect(customersApi.exportData).toHaveBeenCalledWith("tenant-1", CUSTOMER);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="dados-cliente-44444444.json"');
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(await response.text()).toBe('{"customer":{"name":"Maria"}}');
  });

  it("maps an erased customer (422) and API outages to friendly JSON errors", async () => {
    customersApi.exportData.mockRejectedValueOnce(new ApiError(422, "business_rule_violation", "the personal data of this customer was erased: there is nothing to export"));
    const erased = await call();
    expect(erased.status).toBe(422);
    expect(await erased.json()).toEqual({ error: "Os dados pessoais deste cliente já foram removidos: não há o que exportar." });
    customersApi.exportData.mockRejectedValueOnce(new ApiError(403, "forbidden", "Missing permission"));
    expect(await (await call()).json()).toMatchObject({ error: expect.stringMatching(/permissão/) });
    customersApi.exportData.mockRejectedValueOnce(new Error("socket hang up"));
    expect((await call()).status).toBe(500);
    customersApi.exportData.mockRejectedValueOnce(new ApiError(0, "network_error", "Could not reach the API"));
    expect((await call()).status).toBe(502);
  });
});
