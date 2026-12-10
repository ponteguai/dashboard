import { describe, expect, it } from "vitest";
import type { BillingOverview } from "@/lib/api/types";
import {
  canOpenPortal,
  canStartCheckout,
  estimateFeeCents,
  feePercent,
  formatLimit,
  hasActiveSubscription,
  isSafeRedirectUrl,
  monthlyResetText,
  parseCheckoutReturn,
  PLAN_RESOURCES,
  totalFees,
  usageOf,
} from "./billing";

type Sub = NonNullable<BillingOverview["subscription"]>;
const sub = (status: Sub["status"]): Sub => ({ status, planKey: "pro", startedAt: null, currentPeriodEnd: null, cancelAtPeriodEnd: false });

describe("fee math", () => {
  it("formats basis points as pt-BR percentages", () => {
    expect(feePercent(100)).toBe("1%");
    expect(feePercent(150)).toBe("1,5%");
    expect(feePercent(25)).toBe("0,25%");
    expect(feePercent(0)).toBe("0%");
  });

  it("floors like the API and stays exact for very large amounts", () => {
    expect(estimateFeeCents(10_000, 100)).toBe(100);
    expect(estimateFeeCents(999, 100)).toBe(9);
    expect(estimateFeeCents(0, 300)).toBe(0);
    expect(estimateFeeCents(9_007_199_254_740_991, 10_000)).toBe(9_007_199_254_740_991);
    expect(estimateFeeCents(9_007_199_254_740_991, 1)).toBe(900_719_925_474);
  });

  it("returns 0 for invalid input instead of throwing", () => {
    expect(estimateFeeCents(-1, 100)).toBe(0);
    expect(estimateFeeCents(1.5, 100)).toBe(0);
    expect(estimateFeeCents(100, -5)).toBe(0);
  });

  it("sums the fee history", () => {
    expect(totalFees([{ feeCents: 150 }, { feeCents: 275 }])).toBe(425);
    expect(totalFees([])).toBe(0);
  });
});

describe("usageOf", () => {
  it("reports unlimited plans without a percentage", () => {
    expect(usageOf(12, null)).toEqual({ used: 12, limit: null, percent: null, level: "unlimited" });
    expect(formatLimit(null)).toBe("Ilimitado");
    expect(formatLimit(5)).toBe("5");
  });

  it("warns from 80% and blocks at the limit", () => {
    expect(usageOf(1, 5)).toMatchObject({ percent: 20, level: "ok" });
    expect(usageOf(4, 5)).toMatchObject({ percent: 80, level: "warning" });
    expect(usageOf(5, 5)).toMatchObject({ percent: 100, level: "full" });
  });

  it("caps over-limit usage at 100% (downgrades keep existing data) and handles a zero limit", () => {
    expect(usageOf(7, 5)).toMatchObject({ percent: 100, level: "full" });
    expect(usageOf(0, 0)).toMatchObject({ percent: 100, level: "full" });
  });
});

describe("plan resources", () => {
  it("lists the six limited dimensions, two of them monthly", () => {
    expect(PLAN_RESOURCES.map((resource) => resource.limitKey)).toEqual(["stores", "members", "channels", "agents", "aiRepliesPerMonth", "designRunsPerMonth"]);
    expect(PLAN_RESOURCES.filter((resource) => resource.monthly).map((resource) => resource.usageKey)).toEqual(["aiReplies", "designRuns"]);
  });

  it("says when the monthly counters renew (period end is the 1st at 00:00 in Brazil)", () => {
    expect(monthlyResetText("2027-01-01T03:00:00.000Z")).toBe("Renova em 01/01/2027.");
    expect(monthlyResetText(null)).toBeUndefined();
  });
});

describe("subscription state", () => {
  it("treats trialing, active and past_due as active (the paid plan is in force)", () => {
    for (const status of ["trialing", "active", "past_due"] as const) expect(hasActiveSubscription(sub(status))).toBe(true);
    for (const status of ["none", "incomplete", "incomplete_expired", "canceled", "unpaid", "paused"] as const) expect(hasActiveSubscription(sub(status))).toBe(false);
    expect(hasActiveSubscription(null)).toBe(false);
  });

  it("allows checkout only when billing is on and there is no active subscription", () => {
    expect(canStartCheckout({ enabled: true, subscription: null })).toBe(true);
    expect(canStartCheckout({ enabled: true, subscription: sub("canceled") })).toBe(true);
    expect(canStartCheckout({ enabled: true, subscription: sub("active") })).toBe(false);
    expect(canStartCheckout({ enabled: false, subscription: null })).toBe(false);
  });

  it("offers the portal once a billing account exists", () => {
    expect(canOpenPortal({ enabled: true, subscription: null })).toBe(false);
    expect(canOpenPortal({ enabled: true, subscription: sub("canceled") })).toBe(true);
    expect(canOpenPortal({ enabled: false, subscription: sub("active") })).toBe(false);
  });
});

describe("checkout return query", () => {
  it("accepts only the two values Stripe flows use", () => {
    expect(parseCheckoutReturn("success")).toBe("success");
    expect(parseCheckoutReturn(["cancelled", "x"])).toBe("cancelled");
    expect(parseCheckoutReturn("hacked")).toBeNull();
    expect(parseCheckoutReturn(undefined)).toBeNull();
  });
});

describe("isSafeRedirectUrl", () => {
  it("accepts https and rejects everything else", () => {
    expect(isSafeRedirectUrl("https://checkout.stripe.com/c/pay/cs_test_1")).toBe(true);
    expect(isSafeRedirectUrl("http://checkout.stripe.com/x")).toBe(false);
    expect(isSafeRedirectUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeRedirectUrl("https://user:pw@evil.com")).toBe(false);
    expect(isSafeRedirectUrl("//evil.com")).toBe(false);
  });

  it("allows local http only when explicitly enabled (development fakes of Stripe)", () => {
    expect(isSafeRedirectUrl("http://localhost:12111/pay", true)).toBe(true);
    expect(isSafeRedirectUrl("http://localhost:12111/pay", false)).toBe(false);
    expect(isSafeRedirectUrl("http://evil.com/pay", true)).toBe(false);
  });
});
