import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ approve: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => undefined }));
vi.mock("react", async (importOriginal) => ({ ...(await importOriginal<typeof import("react")>()), cache: <T extends (...args: never[]) => unknown>(fn: T) => fn }));
vi.mock("@/lib/api/assistant", () => ({ orderRequests: api }));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ tenant: { tenantId: "tenant-1" }, can: () => true }),
}));

import { approveOrderRequestAction } from "./actions";

const REQUEST = "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f";
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

beforeEach(() => vi.clearAllMocks());

describe("approveOrderRequestAction", () => {
  it("sends the quote by default (the box is checked) and says so", async () => {
    api.approve.mockResolvedValue({ id: "order-1", customerNotification: "sent" });
    const result = await approveOrderRequestAction(null, form({ requestId: REQUEST, unitPricesCents: "[4990]", notifyCustomer: "on" }));
    expect(api.approve).toHaveBeenCalledWith("tenant-1", REQUEST, [4990], true);
    expect(result).toMatchObject({ ok: true, message: expect.stringContaining("cotação enviada ao cliente"), redirectTo: "/orders/order-1" });
  });

  it("does not ask the API to send anything when the box is cleared", async () => {
    api.approve.mockResolvedValue({ id: "order-1", customerNotification: "skipped" });
    const result = await approveOrderRequestAction(null, form({ requestId: REQUEST, unitPricesCents: "[4990]" }));
    expect(api.approve).toHaveBeenCalledWith("tenant-1", REQUEST, [4990], false);
    expect(result).toMatchObject({ ok: true, message: "Pedido criado a partir da solicitação." });
  });

  it("tells the staff to warn the customer when the quote could not go out", async () => {
    api.approve.mockResolvedValue({ id: "order-1", customerNotification: "no_channel" });
    expect(await approveOrderRequestAction(null, form({ requestId: REQUEST, unitPricesCents: "[4990]", notifyCustomer: "on" }))).toMatchObject({ ok: true, message: expect.stringContaining("avise-o") });
    api.approve.mockResolvedValue({ id: "order-1", customerNotification: "failed" });
    expect(await approveOrderRequestAction(null, form({ requestId: REQUEST, unitPricesCents: "[4990]", notifyCustomer: "on" }))).toMatchObject({ ok: true, message: expect.stringContaining("avise o cliente") });
  });
});
