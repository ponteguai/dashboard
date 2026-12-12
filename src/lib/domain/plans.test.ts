import { describe, expect, it } from "vitest";
import { currentPriceOf, explainPlanFailure, feeBpsToPercentInput, limitText, parseFeePercent, parseLimitInput, planStatusMeta, sortPlans, STRIPE_NOT_CONFIGURED } from "./plans";

describe("fee percent <-> basis points", () => {
  it("accepts whole and decimal percents with comma or dot", () => {
    expect(parseFeePercent("2")).toBe(200);
    expect(parseFeePercent("1,5")).toBe(150);
    expect(parseFeePercent(" 0.25 % ")).toBe(25);
    expect(parseFeePercent("0")).toBe(0);
    expect(parseFeePercent("100")).toBe(10_000);
    expect(parseFeePercent("1,234")).toBe(123);
    expect(parseFeePercent("1,235")).toBe(124);
  });

  it("rejects blank, negative, above 100% or malformed input", () => {
    for (const bad of ["", "-1", "100,01", "101", "abc", "1,2,3", "1,23456"]) expect(parseFeePercent(bad), bad).toBeNull();
  });

  it("formats bps for the input and survives a round trip", () => {
    expect(feeBpsToPercentInput(150)).toBe("1,5");
    expect(feeBpsToPercentInput(200)).toBe("2");
    expect(feeBpsToPercentInput(7)).toBe("0,07");
    for (const bps of [0, 1, 7, 50, 150, 333, 10_000]) expect(parseFeePercent(feeBpsToPercentInput(bps))).toBe(bps);
  });
});

describe("limit inputs", () => {
  it("is null only when Ilimitado is checked", () => {
    expect(parseLimitInput("5", true)).toEqual({ ok: true, value: null });
    expect(parseLimitInput(undefined, true)).toEqual({ ok: true, value: null });
    expect(parseLimitInput("", false).ok).toBe(false);
    expect(parseLimitInput(undefined, false).ok).toBe(false);
  });

  it("takes whole numbers 0-1.000.000, with thousand separators", () => {
    expect(parseLimitInput("0", false)).toEqual({ ok: true, value: 0 });
    expect(parseLimitInput(" 1.000 ", false)).toEqual({ ok: true, value: 1000 });
    expect(parseLimitInput("1000000", false)).toEqual({ ok: true, value: 1_000_000 });
    for (const bad of ["-1", "1,5", "1.5", "1000001", "dez"]) expect(parseLimitInput(bad, false).ok, bad).toBe(false);
  });

  it("formats null as ilimitado", () => {
    expect(limitText(null)).toBe("ilimitado");
    expect(limitText(1500)).toBe("1.500");
  });
});

describe("plan helpers", () => {
  const price = (status: "current" | "retired", amountCents: number) => ({ id: `${status}-${amountCents}`, stripePriceId: "price_x", amountCents, status, createdAt: "2026-01-01T00:00:00Z", subscribers: 0 });

  it("finds the current price", () => {
    expect(currentPriceOf({ prices: [price("retired", 100), price("current", 200)] })?.amountCents).toBe(200);
    expect(currentPriceOf({ prices: [price("retired", 100)] })).toBeNull();
    expect(currentPriceOf({ prices: [] })).toBeNull();
  });

  it("orders by sortOrder, then name", () => {
    const plans = [
      { sortOrder: 2, name: "Pro" },
      { sortOrder: 0, name: "Padrão" },
      { sortOrder: 2, name: "Plus" },
    ];
    expect(sortPlans(plans).map((plan) => plan.name)).toEqual(["Padrão", "Plus", "Pro"]);
  });

  it("labels the status (default first)", () => {
    expect(planStatusMeta({ isDefault: true, status: "active" }).label).toBe("Padrão");
    expect(planStatusMeta({ isDefault: false, status: "active" }).label).toBe("Ativo");
    expect(planStatusMeta({ isDefault: false, status: "archived" }).label).toBe("Arquivado");
  });
});

describe("explainPlanFailure", () => {
  const failure = (code: string, detail?: string) => ({ ok: false as const, error: "genérico", code, detail });

  it("explains that Stripe is not configured", () => {
    expect(explainPlanFailure(failure("billing_not_configured"))).toMatchObject({ error: STRIPE_NOT_CONFIGURED, detail: undefined });
  });

  it("maps API messages to pt-BR and to the field they belong to", () => {
    expect(explainPlanFailure(failure("conflict", 'a plan with the key "pro" already exists'))).toMatchObject({ error: "Já existe um plano com essa chave.", fieldErrors: { key: "Já existe um plano com essa chave." } });
    expect(explainPlanFailure(failure("conflict", 'that Stripe price already belongs to the plan "plus"')).fieldErrors?.stripePriceId).toContain("plus");
    expect(explainPlanFailure(failure("conflict", "that is already the current price")).fieldErrors?.monthlyPriceCents).toBe("Esse já é o preço atual do plano.");
    expect(explainPlanFailure(failure("business_rule_violation", "the default plan cannot be archived: it serves every tenant without a subscription")).error).toMatch(/padrão não pode ser arquivado/);
    expect(explainPlanFailure(failure("validation_error", "Stripe price price_1 cannot be used: it is inactive")).fieldErrors?.stripePriceId).toMatch(/ativo, ser mensal/);
  });

  it("leaves unknown failures alone", () => {
    const other = failure("not_found", "Plan x not found");
    expect(explainPlanFailure(other)).toBe(other);
  });

  it("translates every known plan rule", () => {
    for (const detail of [
      "Stripe has no price price_1",
      "the plan changed while the price was being created: try again",
      "the plan is already archived",
      "the plan is already active",
      "the default plan has no trial: it applies when there is no subscription",
      "the default plan has no price",
      "an archived plan has no price to change: unarchive it first",
    ]) {
      expect(explainPlanFailure(failure("business_rule_violation", detail)).error, detail).not.toBe("genérico");
    }
  });
});
