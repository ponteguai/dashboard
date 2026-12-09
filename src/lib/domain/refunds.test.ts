import { describe, expect, it } from "vitest";
import { afterAttempt, fingerprintOf, IDEMPOTENCY_KEY_RE, isValidIdempotencyKey, keyFor, newIdempotencyKey, outcomeOf } from "./idempotency";
import {
  canOfferRefund,
  offersManualRefund,
  pendingRefundCents,
  REFUND_REASON_LABELS,
  refundReasonLabel,
  refundStateLabel,
  refundSummary,
  resolveRefundAmount,
} from "./refunds";
import { REFUND_REASONS } from "@/lib/api/types";
import { statusMeta } from "./status";

const refund = (status: "pending" | "succeeded" | "failed", amountCents: number) => ({ status, amountCents });

describe("refundSummary", () => {
  it("separates paid, refunded, in processing, still refundable and net", () => {
    expect(refundSummary({ totalCents: 10000, refundedCents: 2500 }, [refund("succeeded", 2500), refund("pending", 1500), refund("failed", 3000)])).toEqual({
      paidCents: 10000,
      refundedCents: 2500,
      pendingCents: 1500,
      remainingCents: 6000,
      netCents: 7500,
    });
  });

  it("never goes below zero or above the total (a refund can never exceed what was paid)", () => {
    expect(refundSummary({ totalCents: 5000, refundedCents: 9999 })).toMatchObject({ refundedCents: 5000, remainingCents: 0, netCents: 0 });
    expect(refundSummary({ totalCents: 5000, refundedCents: 4000 }, [refund("pending", 4000)])).toMatchObject({ remainingCents: 0 });
    expect(refundSummary({ totalCents: 5000, refundedCents: -3 })).toMatchObject({ refundedCents: 0, remainingCents: 5000 });
  });

  it("ignores failed refunds: they free their amount", () => {
    expect(pendingRefundCents([refund("failed", 100), refund("succeeded", 200)])).toBe(0);
    expect(pendingRefundCents([refund("pending", 100), refund("pending", 250)])).toBe(350);
  });
});

describe("canOfferRefund", () => {
  const paid = { paidAt: "2026-12-01T10:00:00Z", totalCents: 10000, refundedCents: 0 };

  it("needs a paid order, money left and a role with orders:refund", () => {
    expect(canOfferRefund(paid, true)).toBe(true);
    expect(canOfferRefund(paid, false)).toBe(false); // operators/support never see the button
    expect(canOfferRefund({ ...paid, paidAt: null }, true)).toBe(false);
    expect(canOfferRefund({ ...paid, refundedCents: 10000 }, true)).toBe(false);
    expect(canOfferRefund(paid, true, [refund("pending", 10000)])).toBe(false);
  });
});

describe("resolveRefundAmount", () => {
  it("a full refund is exactly what remains", () => {
    expect(resolveRefundAmount("full", null, 6000)).toEqual({ ok: true, amountCents: 6000 });
    expect(resolveRefundAmount("full", 123, 6000)).toEqual({ ok: true, amountCents: 6000 });
  });

  it("a partial refund is 1 centavo up to the remainder", () => {
    expect(resolveRefundAmount("partial", 1, 6000)).toEqual({ ok: true, amountCents: 1 });
    expect(resolveRefundAmount("partial", 6000, 6000)).toEqual({ ok: true, amountCents: 6000 });
    expect(resolveRefundAmount("partial", 6001, 6000)).toEqual({ ok: false, message: "O valor é maior do que ainda pode ser reembolsado." });
    expect(resolveRefundAmount("partial", null, 6000)).toEqual({ ok: false, message: "Informe o valor a reembolsar." });
    expect(resolveRefundAmount("partial", 0, 6000).ok).toBe(false);
    expect(resolveRefundAmount("partial", -5, 6000).ok).toBe(false);
    expect(resolveRefundAmount("partial", 1.5, 6000).ok).toBe(false);
  });

  it("refuses everything when nothing is left", () => {
    expect(resolveRefundAmount("full", null, 0)).toEqual({ ok: false, message: "Não há mais valor a reembolsar neste pedido." });
    expect(resolveRefundAmount("partial", 100, 0).ok).toBe(false);
  });
});

describe("labels and states", () => {
  it("has a pt-BR label for every reason the API accepts, and falls back to the raw value", () => {
    for (const reason of REFUND_REASONS) expect(REFUND_REASON_LABELS[reason]).toBeTruthy();
    expect(refundReasonLabel("fraud")).toBe("Suspeita de fraude");
    expect(refundReasonLabel("new_reason")).toBe("new_reason");
  });

  it("maps refund and payment statuses with colors", () => {
    expect(statusMeta("refund", "pending")).toEqual({ label: "Em processamento", tone: "warning" });
    expect(statusMeta("refund", "succeeded")).toEqual({ label: "Reembolsado", tone: "success" });
    expect(statusMeta("refund", "failed")).toEqual({ label: "Falhou", tone: "danger" });
    expect(statusMeta("payment", "partially_refunded")).toEqual({ label: "Reembolsado em parte", tone: "warning" });
    expect(statusMeta("payment", "refunded").label).toBe("Reembolsado");
  });

  it("offers the manual path only for refund_not_supported", () => {
    expect(offersManualRefund("refund_not_supported")).toBe(true);
    for (const code of ["business_rule_violation", "gateway_error", "conflict", "forbidden", undefined]) expect(offersManualRefund(code)).toBe(false);
  });

  it("tells none, partial or full from the order", () => {
    expect(refundStateLabel({ totalCents: 100, refundedCents: 0 })).toBe("none");
    expect(refundStateLabel({ totalCents: 100, refundedCents: 40 })).toBe("partial");
    expect(refundStateLabel({ totalCents: 100, refundedCents: 100 })).toBe("full");
  });
});

describe("idempotency keys", () => {
  it("generates keys the API accepts (8-128 chars of letters, digits and . _ : -)", () => {
    const key = newIdempotencyKey();
    expect(key).toMatch(/^refund-[0-9a-f-]{36}$/);
    expect(isValidIdempotencyKey(key)).toBe(true);
    expect(newIdempotencyKey()).not.toBe(key);
    expect(newIdempotencyKey("x", () => "12345678")).toBe("x-12345678");
  });

  it("recognizes invalid keys", () => {
    for (const bad of ["", "short", "has space in it", "ação-ação-ação", "x".repeat(129), "semi;colon-12345"]) expect(isValidIdempotencyKey(bad), bad).toBe(false);
    expect(IDEMPOTENCY_KEY_RE.test("a.b_c:d-e1234")).toBe(true);
  });

  it("refuses to build an invalid key", () => {
    expect(() => newIdempotencyKey("refund", () => "bad key!")).toThrow();
  });
});

describe("idempotency key lifecycle", () => {
  const fingerprintA = fingerprintOf({ orderId: "o1", amountCents: 1000, reason: "fraud", note: undefined, manual: false });
  let counter = 0;
  const make = () => `refund-key-${(counter += 1)}-abcdef`;

  it("the same request keeps its key (a retry after a timeout replays instead of refunding twice)", () => {
    const first = keyFor(null, fingerprintA, make);
    const retry = keyFor(first, fingerprintA, make);
    expect(retry).toBe(first);
    expect(retry.key).toBe(first.key);
  });

  it("changed data gets a fresh key (the API answers 409 when one key meets two different refunds)", () => {
    const first = keyFor(null, fingerprintA, make);
    const other = keyFor(first, fingerprintOf({ orderId: "o1", amountCents: 500, reason: "fraud", manual: false }), make);
    expect(other.key).not.toBe(first.key);
    // switching to a manual record is a different refund too
    expect(keyFor(first, fingerprintOf({ orderId: "o1", amountCents: 1000, reason: "fraud", note: undefined, manual: true }), make).key).not.toBe(first.key);
  });

  it("fingerprints ignore property order and undefined", () => {
    expect(fingerprintOf({ b: 1, a: 2 })).toBe(fingerprintOf({ a: 2, b: 1, c: undefined }));
    expect(fingerprintOf({ a: 1 })).not.toBe(fingerprintOf({ a: 2 }));
  });

  it("forgets the key after a success or a key conflict, keeps it after any other failure (so retries replay)", () => {
    const state = keyFor(null, fingerprintA, make);
    expect(afterAttempt(state, "success")).toBeNull();
    expect(afterAttempt(state, "key_conflict")).toBeNull();
    expect(afterAttempt(state, "other_failure")).toBe(state);
  });

  it("classifies an action result", () => {
    expect(outcomeOf({ ok: true })).toBe("success");
    expect(outcomeOf({ ok: false, code: "conflict" })).toBe("key_conflict");
    for (const code of ["gateway_error", "timeout", "refund_not_supported", "forbidden", undefined]) expect(outcomeOf({ ok: false, code })).toBe("other_failure");
  });
});
