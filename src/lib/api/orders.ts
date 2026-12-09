import { apiFetch, apiFetchMeta, apiFetchPage } from "./client";
import { normalizeOrder } from "./normalize";
import type {
  AddShipmentEventInput,
  AddShipmentInput,
  CreateOrderInput,
  CreateRefundInput,
  Order,
  OrderDetail,
  OrderStatus,
  OrderSummary,
  Payment,
  PaymentMethod,
  Refund,
  Shipment,
  ShipmentEvent,
  UpdateOrderInput,
  UpdateShipmentInput,
} from "./types";

export interface ListOrdersParams {
  status?: OrderStatus;
  storeId?: string;
  customerId?: string;
  q?: string;
  /** `exclude` = live orders only, `only` = test orders only; omitted = all (the API default). */
  test?: "exclude" | "only";
  limit?: number;
  offset?: number;
}

export const orders = {
  /** A page of orders plus the total matching the filters (`X-Total-Count`, null when missing). */
  list: async (tenantId: string, params: ListOrdersParams = {}) => {
    const page = await apiFetchPage<OrderSummary>("/orders", { tenantId, query: { ...params } });
    return { ...page, items: page.items.map(normalizeOrder) };
  },

  get: async (tenantId: string, orderId: string) => normalizeOrder(await apiFetch<OrderDetail>(`/orders/${orderId}`, { tenantId })),

  create: async (tenantId: string, input: CreateOrderInput) => normalizeOrder(await apiFetch<Order>("/orders", { method: "POST", tenantId, body: input })),

  /** Delivery address and notes (missing = keep, null = clear). Rejected for cancelled/completed orders. */
  update: async (tenantId: string, orderId: string, input: UpdateOrderInput) =>
    normalizeOrder(await apiFetch<Order>(`/orders/${orderId}`, { method: "PATCH", tenantId, body: input })),

  markPaid: async (tenantId: string, orderId: string) => normalizeOrder(await apiFetch<Order>(`/orders/${orderId}/mark-paid`, { method: "POST", tenantId })),

  cancel: async (tenantId: string, orderId: string) => normalizeOrder(await apiFetch<Order>(`/orders/${orderId}/cancel`, { method: "POST", tenantId })),

  addShipment: (tenantId: string, orderId: string, input: AddShipmentInput) =>
    apiFetch<Shipment>(`/orders/${orderId}/shipments`, { method: "POST", tenantId, body: input }),

  updateShipment: (tenantId: string, orderId: string, shipmentId: string, input: UpdateShipmentInput) =>
    apiFetch<Shipment>(`/orders/${orderId}/shipments/${shipmentId}`, { method: "PATCH", tenantId, body: input }),

  listPayments: (tenantId: string, orderId: string) => apiFetch<Payment[]>(`/orders/${orderId}/payments`, { tenantId }),

  createPaymentLink: (tenantId: string, orderId: string, input: { acceptedMethods?: PaymentMethod[]; maxInstallments?: number } = {}) =>
    apiFetch<Payment>(`/orders/${orderId}/payments/link`, { method: "POST", tenantId, body: input }),

  /** Issues (and rotates) the customer tracking token. Returned once. */
  createShareLink: (tenantId: string, orderId: string) =>
    apiFetch<{ token: string }>(`/orders/${orderId}/share-link`, { method: "POST", tenantId }),

  listRefunds: (tenantId: string, orderId: string) => apiFetch<Refund[]>(`/orders/${orderId}/refunds`, { tenantId }),

  /**
   * Refunds (part of) a paid order. `Idempotency-Key` is required: repeating a call with the same key replays the first
   * answer (`replayed: true`) and never refunds twice; the same key with another amount/reason is a 409.
   */
  async createRefund(tenantId: string, orderId: string, input: CreateRefundInput, idempotencyKey: string): Promise<{ refund: Refund; replayed: boolean }> {
    const { data, headers } = await apiFetchMeta<Refund>(`/orders/${orderId}/refunds`, {
      method: "POST",
      tenantId,
      body: input,
      headers: { "Idempotency-Key": idempotencyKey },
      timeoutMs: 45_000, // the gateway call happens inside the request
    });
    return { refund: data, replayed: headers.get("idempotent-replayed") === "true" };
  },

  listShipmentEvents: (tenantId: string, orderId: string, shipmentId: string) =>
    apiFetch<ShipmentEvent[]>(`/orders/${orderId}/shipments/${shipmentId}/events`, { tenantId }),

  /** A manual timeline entry; it does not change the shipment status. */
  addShipmentEvent: (tenantId: string, orderId: string, shipmentId: string, input: AddShipmentEventInput) =>
    apiFetch<ShipmentEvent>(`/orders/${orderId}/shipments/${shipmentId}/events`, { method: "POST", tenantId, body: input }),
};
