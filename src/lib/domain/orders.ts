import type { Order, OrderItem, OrderStatus, Shipment, ShipmentStatus } from "@/lib/api/types";

/** Same state machine as the API (`Order.updateShipment`). */
export const SHIPMENT_TRANSITIONS: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  pending: ["posted", "cancelled"],
  posted: ["in_transit", "delivered", "failed", "cancelled"],
  in_transit: ["delivered", "failed"],
  failed: ["in_transit", "cancelled"],
  delivered: [],
  cancelled: [],
};

/** Statuses a shipment can be set to, the current one first (keeping it is always allowed). */
export function allowedShipmentStatuses(current: ShipmentStatus): ShipmentStatus[] {
  return [current, ...SHIPMENT_TRANSITIONS[current]];
}

export function isShipmentFinal(status: ShipmentStatus): boolean {
  return SHIPMENT_TRANSITIONS[status].length === 0;
}

const isActive = (shipment: Shipment) => shipment.status !== "cancelled";

/** Quantity of every order item assigned to non-cancelled shipments. */
export function allocatedByItem(order: Pick<Order, "shipments">): Map<string, number> {
  const allocated = new Map<string, number>();
  for (const shipment of order.shipments.filter(isActive)) {
    for (const item of shipment.items) {
      allocated.set(item.orderItemId, (allocated.get(item.orderItemId) ?? 0) + item.quantity);
    }
  }
  return allocated;
}

export function remainingQuantity(order: Pick<Order, "items" | "shipments">, orderItemId: string): number {
  const item = order.items.find((candidate) => candidate.id === orderItemId);
  if (!item) return 0;
  return Math.max(item.quantity - (allocatedByItem(order).get(orderItemId) ?? 0), 0);
}

export interface ItemAllocation {
  item: OrderItem;
  allocated: number;
  remaining: number;
}

/** Every order item with how much is already in shipments and how much is still unallocated. */
export function itemAllocations(order: Pick<Order, "items" | "shipments">): ItemAllocation[] {
  const allocated = allocatedByItem(order);
  return order.items.map((item) => {
    const done = allocated.get(item.id) ?? 0;
    return { item, allocated: done, remaining: Math.max(item.quantity - done, 0) };
  });
}

export function unallocatedItems(order: Pick<Order, "items" | "shipments">): ItemAllocation[] {
  return itemAllocations(order).filter((entry) => entry.remaining > 0);
}

export function canAddShipment(order: Pick<Order, "status" | "items" | "shipments">): boolean {
  return (order.status === "paid" || order.status === "in_fulfillment") && unallocatedItems(order).length > 0;
}

export function canMarkPaid(order: Pick<Order, "status">): boolean {
  return order.status === "pending_payment";
}

/** Mirrors the API rule: no cancelling once a shipment left `pending`. */
export function canCancelOrder(order: Pick<Order, "status" | "shipments">): boolean {
  if (order.status === "cancelled" || order.status === "completed") return false;
  return order.shipments.every((shipment) => shipment.status === "pending" || shipment.status === "cancelled");
}

export interface AllocationRequest {
  orderItemId: string;
  quantity: number;
}

export type AllocationProblem = { orderItemId: string; message: string };

/** Drops empty lines and reports lines above what is still unallocated. */
export function validateAllocation(
  order: Pick<Order, "items" | "shipments">,
  requested: AllocationRequest[],
): { items: AllocationRequest[]; problems: AllocationProblem[] } {
  const items = requested.filter((entry) => entry.quantity > 0);
  const problems: AllocationProblem[] = [];
  const seen = new Set<string>();

  for (const entry of items) {
    if (!Number.isInteger(entry.quantity)) {
      problems.push({ orderItemId: entry.orderItemId, message: "A quantidade deve ser um número inteiro." });
      continue;
    }
    if (seen.has(entry.orderItemId)) {
      problems.push({ orderItemId: entry.orderItemId, message: "Item repetido no envio." });
      continue;
    }
    seen.add(entry.orderItemId);
    const remaining = remainingQuantity(order, entry.orderItemId);
    if (entry.quantity > remaining) {
      problems.push({ orderItemId: entry.orderItemId, message: `Só restam ${remaining} unidade(s) para enviar.` });
    }
  }
  return { items, problems };
}

export function orderTotal(lines: Array<{ quantity: number; unitPriceCents: number }>): number {
  return lines.reduce((sum, line) => sum + line.quantity * line.unitPriceCents, 0);
}

/** Wholesale customers get the wholesale price when the product has one (same rule as the API). */
export function unitPriceFor(
  product: { retailPriceCents: number; wholesalePriceCents: number | null },
  kind: "retail" | "wholesale",
): number {
  return kind === "wholesale" && product.wholesalePriceCents !== null ? product.wholesalePriceCents : product.retailPriceCents;
}

/** Orders that still need the customer's contact data; the API refuses to erase a customer who has any (`OPEN_ORDER_STATUSES`). */
export const OPEN_ORDER_STATUSES: readonly OrderStatus[] = ["pending_payment", "paid", "in_fulfillment"];

export function countOpenOrders(orders: ReadonlyArray<{ status: OrderStatus }>): number {
  return orders.filter((order) => OPEN_ORDER_STATUSES.includes(order.status)).length;
}
