import { describe, expect, it } from "vitest";
import type { Order, Shipment } from "@/lib/api/types";
import {
  allowedShipmentStatuses,
  canAddShipment,
  canCancelOrder,
  canMarkPaid,
  countOpenOrders,
  isShipmentFinal,
  itemAllocations,
  orderTotal,
  remainingQuantity,
  unallocatedItems,
  unitPriceFor,
  validateAllocation,
} from "./orders";

const shipment = (id: string, status: Shipment["status"], items: Array<[string, number]>): Shipment => ({
  id,
  status,
  carrier: null,
  carrierCode: null,
  trackingCode: null,
  trackingUrl: null,
  estimatedDeliveryDate: null,
  contactName: null,
  contactPhone: null,
  notes: null,
  items: items.map(([orderItemId, quantity]) => ({ orderItemId, quantity })),
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
});

const order = (shipments: Shipment[], status: Order["status"] = "paid"): Pick<Order, "items" | "shipments" | "status"> => ({
  status,
  items: [
    { id: "a", productId: "p1", description: "Camiseta", quantity: 10, unitPriceCents: 5000 },
    { id: "b", productId: null, description: "Frete extra", quantity: 2, unitPriceCents: 1500 },
  ],
  shipments,
});

describe("allocation math", () => {
  it("counts only non-cancelled shipments as allocated", () => {
    const o = order([shipment("s1", "posted", [["a", 4]]), shipment("s2", "cancelled", [["a", 6]]), shipment("s3", "pending", [["a", 3], ["b", 2]])]);
    expect(remainingQuantity(o, "a")).toBe(3);
    expect(remainingQuantity(o, "b")).toBe(0);
    expect(remainingQuantity(o, "unknown")).toBe(0);
    expect(itemAllocations(o).map((entry) => [entry.item.id, entry.allocated, entry.remaining])).toEqual([
      ["a", 7, 3],
      ["b", 2, 0],
    ]);
    expect(unallocatedItems(o).map((entry) => entry.item.id)).toEqual(["a"]);
  });

  it("frees the quantity of a cancelled shipment", () => {
    const o = order([shipment("s1", "cancelled", [["a", 10]])]);
    expect(remainingQuantity(o, "a")).toBe(10);
  });

  it("never reports negative remainders", () => {
    const o = order([shipment("s1", "posted", [["a", 15]])]);
    expect(remainingQuantity(o, "a")).toBe(0);
  });
});

describe("validateAllocation", () => {
  const o = order([shipment("s1", "posted", [["a", 4]])]);

  it("drops empty lines and accepts what fits", () => {
    const { items, problems } = validateAllocation(o, [
      { orderItemId: "a", quantity: 6 },
      { orderItemId: "b", quantity: 0 },
    ]);
    expect(items).toEqual([{ orderItemId: "a", quantity: 6 }]);
    expect(problems).toEqual([]);
  });

  it("flags quantities above what remains, duplicates and fractions", () => {
    const { problems } = validateAllocation(o, [
      { orderItemId: "a", quantity: 7 },
      { orderItemId: "b", quantity: 1.5 },
      { orderItemId: "b", quantity: 1 },
      { orderItemId: "b", quantity: 1 },
    ]);
    expect(problems.map((problem) => problem.message)).toEqual(["Só restam 6 unidade(s) para enviar.", "A quantidade deve ser um número inteiro.", "Item repetido no envio."]);
  });
});

describe("order and shipment rules", () => {
  it("mirrors the API state machine", () => {
    expect(allowedShipmentStatuses("pending")).toEqual(["pending", "posted", "cancelled"]);
    expect(allowedShipmentStatuses("posted")).toEqual(["posted", "in_transit", "delivered", "failed", "cancelled"]);
    expect(allowedShipmentStatuses("failed")).toEqual(["failed", "in_transit", "cancelled"]);
    expect(isShipmentFinal("delivered")).toBe(true);
    expect(isShipmentFinal("cancelled")).toBe(true);
    expect(isShipmentFinal("in_transit")).toBe(false);
  });

  it("allows shipments only for paid/in-fulfillment orders with items left", () => {
    expect(canAddShipment(order([], "paid"))).toBe(true);
    expect(canAddShipment(order([], "pending_payment"))).toBe(false);
    expect(canAddShipment(order([], "cancelled"))).toBe(false);
    expect(canAddShipment(order([shipment("s1", "posted", [["a", 10], ["b", 2]])], "in_fulfillment"))).toBe(false);
  });

  it("allows cancelling only before any shipment moved", () => {
    expect(canCancelOrder(order([shipment("s1", "pending", [["a", 1]])], "paid"))).toBe(true);
    expect(canCancelOrder(order([shipment("s1", "posted", [["a", 1]])], "in_fulfillment"))).toBe(false);
    expect(canCancelOrder(order([shipment("s1", "cancelled", [["a", 1]])], "paid"))).toBe(true);
    expect(canCancelOrder(order([], "completed"))).toBe(false);
    expect(canCancelOrder(order([], "cancelled"))).toBe(false);
  });

  it("allows marking as paid only while pending payment", () => {
    expect(canMarkPaid({ status: "pending_payment" })).toBe(true);
    expect(canMarkPaid({ status: "paid" })).toBe(false);
  });
});

describe("pricing", () => {
  it("sums lines in centavos", () => {
    expect(orderTotal([{ quantity: 3, unitPriceCents: 1999 }, { quantity: 1, unitPriceCents: 1 }])).toBe(5998);
    expect(orderTotal([])).toBe(0);
  });

  it("uses the wholesale price only for wholesale customers when the product has one", () => {
    const product = { retailPriceCents: 1000, wholesalePriceCents: 800 };
    expect(unitPriceFor(product, "wholesale")).toBe(800);
    expect(unitPriceFor(product, "retail")).toBe(1000);
    expect(unitPriceFor({ retailPriceCents: 1000, wholesalePriceCents: null }, "wholesale")).toBe(1000);
  });

  it("counts the orders that block erasing a customer's data (pending payment, paid, in fulfillment)", () => {
    const statuses = ["pending_payment", "paid", "in_fulfillment", "completed", "cancelled"] as const;
    expect(countOpenOrders(statuses.map((status) => ({ status })))).toBe(3);
    expect(countOpenOrders([{ status: "completed" }, { status: "cancelled" }])).toBe(0);
    expect(countOpenOrders([])).toBe(0);
  });
});
