import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { classifyAdminProbe, createTtlCache } from "./admin-access";
import {
  ageLabel,
  aiJobStatusLabel,
  checkResolveNote,
  checkSuspensionReason,
  gmvBars,
  gmvSummary,
  isRetryableAiJob,
  minutesUntilResolvable,
  monthLabel,
  pickFilter,
  planKeyFilter,
  REFUND_STATUS_FILTERS,
  resolveResultMessage,
  RESOLVE_OUTCOME_LABELS,
  searchText,
  tenantStatusMeta,
  TENANT_STATUS_FILTERS,
  usagePercent,
  usageText,
} from "./admin";
import { isAllowedWhenSuspended, isTenantSuspended, suspensionInfo } from "./suspension";

describe("admin gate", () => {
  it("treats 401/403/404 as 'not an admin' and everything else as unknown (never remembered)", () => {
    for (const status of [401, 403, 404]) expect(classifyAdminProbe(new ApiError(status, "x", "m"))).toBe("not_admin");
    for (const status of [400, 429, 500, 502, 503]) expect(classifyAdminProbe(new ApiError(status, "x", "m"))).toBe("unknown");
    expect(classifyAdminProbe(new Error("network"))).toBe("unknown");
    expect(classifyAdminProbe(null)).toBe("unknown");
  });

  it("caches with a time to live and a bound", () => {
    let now = 1000;
    const cache = createTtlCache<string, boolean>(60_000, () => now, 2);
    expect(cache.get("a")).toBeUndefined();
    cache.set("a", true);
    expect(cache.get("a")).toBe(true);
    now += 59_999;
    expect(cache.get("a")).toBe(true);
    now += 2;
    expect(cache.get("a")).toBeUndefined();

    cache.set("a", true);
    cache.set("b", false);
    cache.set("c", true); // evicts the oldest
    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("b")).toBe(false);
    expect(cache.get("c")).toBe(true);
    cache.clear();
    expect(cache.get("b")).toBeUndefined();
  });
});

describe("suspension reason", () => {
  it("needs 3-500 characters and collapses whitespace", () => {
    expect(checkSuspensionReason("  Chargeback   em disputa ")).toEqual({ ok: true, reason: "Chargeback em disputa" });
    expect(checkSuspensionReason("  ab ").ok).toBe(false);
    expect(checkSuspensionReason("   ").ok).toBe(false);
    expect(checkSuspensionReason("x".repeat(500)).ok).toBe(true);
    const long = checkSuspensionReason("x".repeat(501));
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.message).toMatch(/500/);
  });
});

describe("filters", () => {
  it("only forwards offered values", () => {
    expect(pickFilter("suspended", TENANT_STATUS_FILTERS)).toBe("suspended");
    expect(pickFilter(["active", "suspended"], TENANT_STATUS_FILTERS)).toBe("active");
    expect(pickFilter("deleted", TENANT_STATUS_FILTERS)).toBeUndefined();
    expect(pickFilter(undefined, TENANT_STATUS_FILTERS)).toBeUndefined();
    expect(searchText("  acme  ")).toBe("acme");
    expect(searchText("x".repeat(300))).toHaveLength(100);
    expect(searchText("   ")).toBeUndefined();
    expect(planKeyFilter(" PRO_2 ")).toBe("pro_2");
    expect(planKeyFilter("a b")).toBeUndefined();
    expect(planKeyFilter("x".repeat(41))).toBeUndefined();
  });

  it("labels tenant and AI job states", () => {
    expect(tenantStatusMeta("suspended")).toEqual({ label: "Suspensa", tone: "danger" });
    expect(tenantStatusMeta("weird")).toEqual({ label: "weird", tone: "neutral" });
    expect(aiJobStatusLabel("dead")).toBe("Morta");
    expect(aiJobStatusLabel("x")).toBe("x");
    expect(isRetryableAiJob("dead")).toBe(true);
    expect(isRetryableAiJob("failed")).toBe(true);
    expect(isRetryableAiJob("done")).toBe(false);
  });
});

describe("GMV chart data", () => {
  it("orders months, scales bars to the best month and never produces NaN", () => {
    const bars = gmvBars([
      { month: "2026-11", gmvCents: 50_000, orders: 5 },
      { month: "2026-09", gmvCents: 0, orders: 0 },
      { month: "2026-10", gmvCents: 100_000, orders: 9 },
    ]);
    expect(bars.map((bar) => [bar.label, bar.percent])).toEqual([["set/2026", 0], ["out/2026", 100], ["nov/2026", 50]]);
    expect(gmvBars([{ month: "2026-01", gmvCents: 0, orders: 0 }])[0]!.percent).toBe(0);
    expect(gmvBars([])).toEqual([]);
    expect(gmvBars([{ month: "2026-01", gmvCents: -500, orders: 1 }])[0]!.percent).toBe(0);
  });

  it("describes the chart for screen readers", () => {
    expect(gmvSummary([])).toBe("Sem vendas nos últimos meses.");
    const summary = gmvSummary(gmvBars([{ month: "2026-12", gmvCents: 12_345, orders: 1 }, { month: "2026-11", gmvCents: 0, orders: 2 }]));
    expect(summary).toMatch(/nov\/2026: R\$\s*0,00 em 2 pedidos; dez\/2026: R\$\s*123,45 em 1 pedido$/);
    expect(monthLabel("2026-12")).toBe("dez/2026");
    expect(monthLabel("2026-13")).toBe("2026-13");
  });

  it("states usage against limits", () => {
    expect(usageText(3, 5)).toBe("3 de 5");
    expect(usageText(3, null)).toBe("3 (sem limite)");
    expect(usagePercent(3, 5)).toBe(60);
    expect(usagePercent(9, 5)).toBe(100);
    expect(usagePercent(3, null)).toBeNull();
    expect(usagePercent(3, 0)).toBeNull();
  });
});

describe("resolving a pending refund", () => {
  it("needs a note of 3-300 characters", () => {
    expect(checkResolveNote("  Conferi   no painel  ")).toEqual({ ok: true, note: "Conferi no painel" });
    expect(checkResolveNote("ab").ok).toBe(false);
    expect(checkResolveNote("   ").ok).toBe(false);
    expect(checkResolveNote("x".repeat(300)).ok).toBe(true);
    expect(checkResolveNote("x".repeat(301))).toMatchObject({ ok: false, message: expect.stringMatching(/300/) });
  });

  it("words the result, and says nothing changed on a replay", () => {
    expect(resolveResultMessage("succeeded", false, 3000)).toMatch(/R\$\s*30,00 marcado como concluído/);
    expect(resolveResultMessage("failed", false, 3000)).toMatch(/não realizado\. O valor foi liberado/);
    expect(resolveResultMessage("succeeded", true, 3000)).toMatch(/já estava concluído: nada mudou/);
    expect(resolveResultMessage("failed", true, 3000)).toMatch(/já estava não realizado: nada mudou/);
  });

  it("tells how long a refund has been pending and when it becomes resolvable", () => {
    const now = new Date("2026-12-07T15:00:00.000Z");
    expect(ageLabel("2026-12-07T14:59:40.000Z", now)).toBe("agora há pouco");
    expect(ageLabel("2026-12-07T14:30:00.000Z", now)).toBe("há 30 min");
    expect(ageLabel("2026-12-07T10:00:00.000Z", now)).toBe("há 5 h");
    expect(ageLabel("2026-12-03T15:00:00.000Z", now)).toBe("há 4 dias");
    expect(ageLabel("nope", now)).toBe("—");
    expect(minutesUntilResolvable("2026-12-07T14:50:00.000Z", now)).toBe(5);
    expect(minutesUntilResolvable("2026-12-07T14:40:00.000Z", now)).toBe(0);
    expect(minutesUntilResolvable("2026-12-07T10:00:00.000Z", now)).toBe(0);
    expect(minutesUntilResolvable("nope", now)).toBe(15);
    expect(pickFilter("succeeded", REFUND_STATUS_FILTERS)).toBe("succeeded");
    expect(pickFilter("weird", REFUND_STATUS_FILTERS)).toBeUndefined();
    expect(Object.keys(RESOLVE_OUTCOME_LABELS)).toEqual(["succeeded", "failed"]);
  });
});

describe("suspended tenant", () => {
  it("recognizes the API's tenant_suspended error only", () => {
    expect(isTenantSuspended(new ApiError(403, "tenant_suspended", "This account is suspended. Contact support."))).toBe(true);
    expect(isTenantSuspended(new ApiError(403, "forbidden", "no"))).toBe(false);
    expect(isTenantSuspended(new Error("tenant_suspended"))).toBe(false);
    expect(isTenantSuspended(null)).toBe(false);
  });

  it("lets a suspended tenant open billing only", () => {
    expect(isAllowedWhenSuspended("/settings/billing")).toBe(true);
    expect(isAllowedWhenSuspended("/settings/billing/")).toBe(true);
    for (const path of ["/", "/orders", "/settings", "/settings/billing-evil", "/admin", "", null, undefined]) expect(isAllowedWhenSuspended(path), String(path)).toBe(false);
  });

  it("reads the reason and date from error.details, as plain one-line text, tolerating anything else", () => {
    const info = (details: Record<string, unknown> | null) => suspensionInfo({ details });
    expect(info({ reason: "  Chargeback\n  em disputa ", suspendedAt: "2026-12-07T15:00:00.000Z" })).toEqual({ reason: "Chargeback em disputa", suspendedAt: "2026-12-07T15:00:00.000Z" });
    expect(info({ reason: "<img src=x onerror=alert(1)>" }).reason).toBe("<img src=x onerror=alert(1)>"); // kept as text: React escapes it on render
    expect(info({ reason: "x".repeat(400) }).reason).toHaveLength(300);
    expect(info({ reason: null, suspendedAt: null })).toEqual({ reason: null, suspendedAt: null });
    expect(info({ reason: 42, suspendedAt: "ontem" })).toEqual({ reason: null, suspendedAt: null });
    expect(info({ reason: "   " }).reason).toBeNull();
    expect(info(null)).toEqual({ reason: null, suspendedAt: null });
  });
});
