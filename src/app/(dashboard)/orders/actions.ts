"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm, mergeFailures } from "@/lib/actions/form";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { customers } from "@/lib/api/customers";
import { orders } from "@/lib/api/orders";
import { products } from "@/lib/api/products";
import { stores } from "@/lib/api/stores";
import type { CustomerKind } from "@/lib/api/types";
import { buildOrderTrackingUrl, trackingUrlConfigFromEnv } from "@/lib/domain/urls";
import { addShipmentEventSchema, addShipmentSchema, createOrderSchema, paymentLinkSchema, updateOrderSchema, updateShipmentSchema } from "@/lib/schemas/orders";
import { addressFormSchema } from "@/lib/schemas/address";
import { uuidField } from "@/lib/schemas/common";

const orderIdSchema = z.object({ orderId: uuidField("Pedido") });

function refreshOrder(orderId: string) {
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath("/");
}

export async function createOrderAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(createOrderSchema, formData);
  const address = parseForm(addressFormSchema, formData);
  if (!parsed.success || !address.success) {
    return mergeFailures(...[parsed, address].flatMap((result) => (result.success ? [] : [result.failure])));
  }
  const { storeId, customerId, items, notes } = parsed.data;
  const { shippingAddress } = address.data;

  return withTenant("orders:write", async ({ tenantId }) => {
    const order = await orders.create(tenantId, { storeId, customerId, items, notes, ...(shippingAddress ? { shippingAddress } : {}) });
    revalidatePath("/orders");
    revalidatePath("/");
    return ok({ message: "Pedido criado.", redirectTo: `/orders/${order.id}` });
  });
}

/** Edits the delivery address (or clears it: pickup) and the notes of an open order. */
export async function updateOrderAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(updateOrderSchema, formData);
  const address = parseForm(addressFormSchema, formData);
  if (!parsed.success || !address.success) {
    return mergeFailures(...[parsed, address].flatMap((result) => (result.success ? [] : [result.failure])));
  }

  return withTenant("orders:write", async ({ tenantId }) => {
    await orders.update(tenantId, parsed.data.orderId, { shippingAddress: address.data.shippingAddress, notes: parsed.data.notes });
    refreshOrder(parsed.data.orderId);
    return ok({ message: "Pedido atualizado." });
  });
}

export async function markOrderPaidAction(orderId: string): Promise<ActionResult> {
  const id = orderIdSchema.safeParse({ orderId });
  if (!id.success) return fail("Pedido inválido.");
  return withTenant("orders:write", async ({ tenantId }) => {
    await orders.markPaid(tenantId, id.data.orderId);
    refreshOrder(id.data.orderId);
    return ok({ message: "Pedido marcado como pago." });
  });
}

export async function cancelOrderAction(orderId: string): Promise<ActionResult> {
  const id = orderIdSchema.safeParse({ orderId });
  if (!id.success) return fail("Pedido inválido.");
  return withTenant("orders:write", async ({ tenantId }) => {
    await orders.cancel(tenantId, id.data.orderId);
    refreshOrder(id.data.orderId);
    return ok({ message: "Pedido cancelado." });
  });
}

export async function createPaymentLinkAction(_previous: unknown, formData: FormData): Promise<ActionResult<{ checkoutUrl: string | null }>> {
  const order = parseForm(orderIdSchema, formData);
  if (!order.success) return order.failure;
  const options = parseForm(paymentLinkSchema, formData);
  if (!options.success) return options.failure;

  return withTenant("orders:write", async ({ tenantId }) => {
    const payment = await orders.createPaymentLink(tenantId, order.data.orderId, {
      acceptedMethods: options.data.acceptedMethods,
      maxInstallments: options.data.maxInstallments,
    });
    revalidatePath(`/orders/${order.data.orderId}`);
    return ok({ message: "Link de pagamento pronto.", checkoutUrl: payment.checkoutUrl });
  });
}

/** Issues a new customer tracking link (rotating the previous one) and returns the full URL. */
export async function issueShareLinkAction(orderId: string): Promise<ActionResult<{ url: string | null; token: string }>> {
  const id = orderIdSchema.safeParse({ orderId });
  if (!id.success) return fail("Pedido inválido.");

  return withTenant("orders:write", async ({ tenantId }) => {
    const order = await orders.get(tenantId, id.data.orderId);
    const domains = await stores.listDomains(tenantId, order.storeId);
    const { token } = await orders.createShareLink(tenantId, order.id);

    const customDomain = domains.find((domain) => domain.status === "active")?.hostname ?? null;
    const url = order.store ? buildOrderTrackingUrl({ token, storeSlug: order.store.slug, customDomain }, trackingUrlConfigFromEnv()) : null;
    return ok({ message: "Novo link gerado. O link anterior deixou de funcionar.", url, token });
  });
}

export async function addShipmentAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const order = parseForm(orderIdSchema, formData);
  if (!order.success) return order.failure;
  const parsed = parseForm(addShipmentSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("shipments:write", async ({ tenantId }) => {
    await orders.addShipment(tenantId, order.data.orderId, parsed.data);
    refreshOrder(order.data.orderId);
    return ok({ message: "Envio criado." });
  });
}

export async function updateShipmentAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const order = parseForm(orderIdSchema, formData);
  if (!order.success) return order.failure;
  const parsed = parseForm(updateShipmentSchema, formData);
  if (!parsed.success) return parsed.failure;
  const { shipmentId, ...patch } = parsed.data;

  return withTenant("shipments:write", async ({ tenantId }) => {
    await orders.updateShipment(tenantId, order.data.orderId, shipmentId, patch);
    refreshOrder(order.data.orderId);
    return ok({ message: "Envio atualizado." });
  });
}

/** Adds a manual entry to the shipment timeline ("Postado na agência", "Tentativa de entrega"...). Needs `orders:write`. */
export async function addShipmentEventAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const order = parseForm(orderIdSchema, formData);
  if (!order.success) return order.failure;
  const parsed = parseForm(addShipmentEventSchema, formData);
  if (!parsed.success) return parsed.failure;
  const { shipmentId, ...event } = parsed.data;

  return withTenant("orders:write", async ({ tenantId }) => {
    await orders.addShipmentEvent(tenantId, order.data.orderId, shipmentId, event);
    revalidatePath(`/orders/${order.data.orderId}`);
    return ok({ message: "Evento adicionado à linha do tempo." });
  });
}

export interface CustomerOption {
  id: string;
  name: string;
  kind: CustomerKind;
  email: string | null;
  phone: string | null;
}

export interface ProductOption {
  id: string;
  sku: string;
  name: string;
  retailPriceCents: number;
  wholesalePriceCents: number | null;
}

/** Typeahead for the order form. Returns at most 8 matches; failures yield an empty list. */
export async function searchCustomersAction(query: string): Promise<CustomerOption[]> {
  const result = await withTenant("read", async ({ tenantId }) => {
    const { items: list } = await customers.list(tenantId, { q: query.trim().slice(0, 100), limit: 8 });
    return ok({ list: list.filter((customer) => !customer.erasedAt).map(({ id, name, kind, email, phone }) => ({ id, name, kind, email, phone })) });
  });
  return result.ok ? result.list : [];
}

export async function searchProductsAction(query: string): Promise<ProductOption[]> {
  const result = await withTenant("read", async ({ tenantId }) => {
    const { items: list } = await products.list(tenantId, { q: query.trim().slice(0, 100), active: true, limit: 8 });
    return ok({ list: list.map(({ id, sku, name, retailPriceCents, wholesalePriceCents }) => ({ id, sku, name, retailPriceCents, wholesalePriceCents })) });
  });
  return result.ok ? result.list : [];
}
