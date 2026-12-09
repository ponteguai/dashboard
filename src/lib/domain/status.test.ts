import { describe, expect, it } from "vitest";
import { CUSTOMER_KIND, DOMAIN_STATUS, ORDER_STATUS, PAYMENT_STATUS, SHIPMENT_STATUS, STORE_STATUS, statusMeta } from "./status";

describe("status maps", () => {
  it("cover every API status with a pt-BR label", () => {
    expect(Object.keys(ORDER_STATUS).sort()).toEqual(["cancelled", "completed", "in_fulfillment", "paid", "pending_payment"]);
    expect(Object.keys(SHIPMENT_STATUS).sort()).toEqual(["cancelled", "delivered", "failed", "in_transit", "pending", "posted"]);
    expect(Object.keys(PAYMENT_STATUS).sort()).toEqual(["canceled", "failed", "paid", "partially_refunded", "pending", "refunded"]);
    expect(Object.keys(STORE_STATUS).sort()).toEqual(["active", "suspended"]);
    expect(Object.keys(DOMAIN_STATUS).sort()).toEqual(["active", "failed", "pending"]);
    for (const map of [ORDER_STATUS, SHIPMENT_STATUS, PAYMENT_STATUS, STORE_STATUS, DOMAIN_STATUS]) {
      for (const meta of Object.values(map)) expect(meta.label).toMatch(/^[A-ZÀ-Ú]/);
    }
  });

  it("labels and colors a few key states", () => {
    expect(statusMeta("order", "pending_payment")).toEqual({ label: "Aguardando pagamento", tone: "warning" });
    expect(statusMeta("shipment", "delivered").tone).toBe("success");
    expect(statusMeta("shipment", "failed").tone).toBe("danger");
    expect(statusMeta("payment", "refunded").label).toBe("Reembolsado");
    expect(statusMeta("domain", "active").label).toBe("Ativo");
  });

  it("falls back to the raw value for unknown statuses", () => {
    expect(statusMeta("order", "archived")).toEqual({ label: "archived", tone: "neutral" });
  });

  it("names customer kinds", () => {
    expect(CUSTOMER_KIND).toEqual({ retail: "Varejo", wholesale: "Atacado" });
  });
});
