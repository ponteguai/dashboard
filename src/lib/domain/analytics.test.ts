import { describe, expect, it } from "vitest";
import type { AgentFunnelCounts } from "@/lib/api/types";
import { addDays, formatShare, funnelSteps, hasFunnelData, parseAnalyticsParams, periodLabel, periodLength, ratio, stepSummary, todayInSaoPaulo } from "./analytics";

const TODAY = "2026-12-13";

const counts = (overrides: Partial<AgentFunnelCounts> = {}): AgentFunnelCounts => ({
  conversations: 0,
  answered: 0,
  handedOff: 0,
  customRequests: 0,
  quotesApproved: 0,
  orders: 0,
  paidOrders: 0,
  revenueCents: 0,
  refundedCents: 0,
  aiReplies: 0,
  ...overrides,
});

describe("analytics period", () => {
  it("defaults to the last 30 days ending today", () => {
    expect(parseAnalyticsParams({}, TODAY)).toEqual({ from: "2026-11-14", to: TODAY, days: 30, error: null });
    expect(periodLength("2026-11-14", TODAY)).toBe(30);
  });

  it("offers the 7, 30 and 90 day presets and ignores any other value", () => {
    expect(parseAnalyticsParams({ days: "7" }, TODAY)).toMatchObject({ from: "2026-12-07", to: TODAY, days: 7 });
    expect(parseAnalyticsParams({ days: "90" }, TODAY)).toMatchObject({ from: "2026-09-15", days: 90 });
    expect(parseAnalyticsParams({ days: "45" }, TODAY)).toMatchObject({ days: 30, error: null });
    expect(parseAnalyticsParams({ days: "abc" }, TODAY)).toMatchObject({ days: 30, error: null });
  });

  it("takes custom dates over the preset, completing a missing end", () => {
    expect(parseAnalyticsParams({ from: "2026-12-01", to: "2026-12-07", days: "7" }, TODAY)).toEqual({ from: "2026-12-01", to: "2026-12-07", days: null, error: null });
    expect(parseAnalyticsParams({ from: "2026-12-01" }, TODAY)).toMatchObject({ from: "2026-12-01", to: TODAY, days: null });
    expect(parseAnalyticsParams({ to: "2026-03-31" }, TODAY)).toMatchObject({ from: "2026-03-02", to: "2026-03-31", days: null });
  });

  it("accepts exactly 366 days and falls back to the default, saying why, for anything invalid", () => {
    expect(parseAnalyticsParams({ from: addDays(TODAY, -365), to: TODAY }, TODAY).error).toBeNull();
    for (const params of [{ from: addDays(TODAY, -366), to: TODAY }, { from: "2026-12-10", to: "2026-12-01" }, { from: "2026-02-30" }, { from: "13/12/2026" }, { to: "ontem" }]) {
      const query = parseAnalyticsParams(params, TODAY);
      expect(query, JSON.stringify(params)).toMatchObject({ from: "2026-11-14", to: TODAY, days: 30 });
      expect(query.error).toEqual(expect.any(String));
    }
  });

  it("keeps the store only when it is a UUID", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(parseAnalyticsParams({ storeId: id }, TODAY).storeId).toBe(id);
    expect(parseAnalyticsParams({ storeId: "x" }, TODAY)).not.toHaveProperty("storeId");
    expect(parseAnalyticsParams({ storeId: id, from: "2026-12-01", to: "2026-12-02" }, TODAY).storeId).toBe(id);
  });

  it("tells today on the Brasília calendar", () => {
    expect(todayInSaoPaulo(new Date("2026-12-13T02:59:00Z"))).toBe("2026-12-12");
    expect(todayInSaoPaulo(new Date("2026-12-13T03:00:00Z"))).toBe("2026-12-13");
  });

  it("writes the period in Brazilian format", () => {
    expect(periodLabel("2026-12-01", "2026-12-07")).toBe("01/12/2026 a 07/12/2026");
    expect(periodLabel("2026-12-01", "2026-12-01")).toBe("01/12/2026");
  });
});

describe("funnel percentages", () => {
  it("has no percentage without a base", () => {
    expect(ratio(5, 0)).toBeNull();
    expect(formatShare(null)).toBe("—");
    expect(formatShare(ratio(1, 3))).toBe("33,3%");
    expect(formatShare(100)).toBe("100%");
    expect(formatShare(0)).toBe("0%");
  });

  it("converts each step against the conversations, and the paid ones against the orders", () => {
    const steps = funnelSteps(counts({ conversations: 40, answered: 30, handedOff: 10, customRequests: 4, quotesApproved: 2, orders: 8, paidOrders: 6, revenueCents: 123_456 }));
    expect(steps.map((step) => step.key)).toEqual(["conversations", "answered", "handedOff", "customRequests", "orders", "paidOrders", "revenue"]);
    const byKey = Object.fromEntries(steps.map((step) => [step.key, step]));
    expect([byKey.answered!.share, byKey.handedOff!.share, byKey.customRequests!.share, byKey.orders!.share]).toEqual([75, 25, 10, 20]);
    expect(byKey.paidOrders).toMatchObject({ share: 75, shareOf: "dos pedidos", bar: 15 });
    expect(byKey.conversations).toMatchObject({ share: null, bar: 100 });
    expect(byKey.revenue).toMatchObject({ display: "R$ 1.234,56", share: null, bar: null });
    expect(stepSummary(byKey.paidOrders!)).toBe("Pagos: 6, 75% dos pedidos");
    expect(stepSummary(byKey.conversations!)).toBe("Conversas: 40");
  });

  it("handles an agent that only replied (no conversations started) without dividing by zero, and caps bars at 100%", () => {
    const empty = funnelSteps(counts({ aiReplies: 3 }));
    expect(empty.every((step) => step.share === null && (step.bar === null || step.bar === 0))).toBe(true);
    expect(funnelSteps(counts({ conversations: 2, customRequests: 5 })).find((step) => step.key === "customRequests")!.bar).toBe(100);
    expect(funnelSteps(counts({ conversations: 3, orders: 0, paidOrders: 0 })).find((step) => step.key === "paidOrders")!.share).toBeNull();
  });

  it("has data when a conversation started or the agent replied", () => {
    expect(hasFunnelData({ agents: [] })).toBe(false);
    expect(hasFunnelData({ agents: [{ agentId: null, name: "Sem agente", ...counts() }] })).toBe(false);
    expect(hasFunnelData({ agents: [{ agentId: null, name: "Sem agente", ...counts({ aiReplies: 1 }) }] })).toBe(true);
  });
});
