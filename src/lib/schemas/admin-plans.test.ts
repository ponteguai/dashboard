import { describe, expect, it } from "vitest";
import { parseForm } from "@/lib/actions/form";
import { createPlanFormSchema, monthlyPriceSchema, planLimitsFormSchema, updatePlanFormSchema } from "./admin-plans";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

const PLAN_ID = "0b0e4a3c-1c3f-4f4e-9a55-0d2f7a9f1111";
const KEY = "plan-3f2a9c1e-0000-4000-8000-000000000000";

const limitsForm = {
  limit_stores: "3",
  limit_members: "1.000",
  unlimited_channels: "on",
  limit_agents: "0",
  unlimited_aiRepliesPerMonth: "on",
  limit_aiRepliesPerMonth: "50",
  limit_designRunsPerMonth: "20",
};

describe("planLimitsFormSchema", () => {
  it("always produces the six limits; Ilimitado wins over a typed number", () => {
    expect(parseForm(planLimitsFormSchema, form(limitsForm))).toEqual({
      success: true,
      data: { stores: 3, members: 1000, channels: null, agents: 0, aiRepliesPerMonth: null, designRunsPerMonth: 20 },
    });
  });

  it("reports every blank or invalid limit on its own field", () => {
    const parsed = parseForm(planLimitsFormSchema, form({ limit_stores: "-1", limit_members: "2" }));
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(Object.keys(parsed.failure.fieldErrors ?? {}).sort()).toEqual(["limit_agents", "limit_aiRepliesPerMonth", "limit_channels", "limit_designRunsPerMonth", "limit_stores"]);
      expect(parsed.failure.fieldErrors?.limit_channels).toBe("Números de WhatsApp: informe um número ou marque «Ilimitado».");
    }
  });
});

describe("createPlanFormSchema", () => {
  const base = { idempotencyKey: KEY, key: "pro", name: " Pro ", description: "", priceSource: "new", monthlyPriceCents: "9900", feePercent: "1,5", trialDays: "14", sortOrder: "" };

  it("builds the create body with a new price and the fee in basis points", () => {
    expect(parseForm(createPlanFormSchema, form(base))).toEqual({
      success: true,
      data: { idempotencyKey: KEY, plan: { key: "pro", name: "Pro", description: undefined, feeBps: 150, trialDays: 14, sortOrder: 0, monthlyPriceCents: 9900 } },
    });
  });

  it("adopts an existing Stripe price instead", () => {
    const parsed = parseForm(createPlanFormSchema, form({ ...base, priceSource: "existing", monthlyPriceCents: "", stripePriceId: "price_1AbC" }));
    expect(parsed).toMatchObject({ success: true, data: { plan: { stripePriceId: "price_1AbC" } } });
    if (parsed.success) expect(parsed.data.plan).not.toHaveProperty("monthlyPriceCents");
    expect(parseForm(createPlanFormSchema, form({ ...base, priceSource: "existing", stripePriceId: "prod_1" })).success).toBe(false);
    expect(parseForm(createPlanFormSchema, form({ ...base, priceSource: "existing" })).success).toBe(false);
  });

  it("enforces the API rules: key slug, price >= R$ 1,00, fee 0-100%, trial 0-90", () => {
    for (const bad of [{ key: "Pro" }, { key: "p" }, { key: "-pro" }, { key: "x".repeat(32) }, { monthlyPriceCents: "99" }, { monthlyPriceCents: "" }, { feePercent: "101" }, { feePercent: "" }, { trialDays: "91" }, { sortOrder: "1001" }, { idempotencyKey: "short" }]) {
      expect(parseForm(createPlanFormSchema, form({ ...base, ...bad })).success, JSON.stringify(bad)).toBe(false);
    }
    const bad = parseForm(createPlanFormSchema, form({ ...base, monthlyPriceCents: "50" }));
    if (!bad.success) expect(bad.failure.fieldErrors?.monthlyPriceCents).toMatch(/R\$ 1,00/);
  });
});

describe("updatePlanFormSchema", () => {
  const base = { planId: PLAN_ID, name: "Pro", description: "", feePercent: "2", trialDays: "7", sortOrder: "-5" };

  it("sends every editable field; a blank description clears it", () => {
    expect(parseForm(updatePlanFormSchema, form(base))).toEqual({ success: true, data: { planId: PLAN_ID, patch: { name: "Pro", description: null, feeBps: 200, trialDays: 7, sortOrder: -5 } } });
  });

  it("omits trialDays when the form has no such field (default plan)", () => {
    const withoutTrial = Object.fromEntries(Object.entries(base).filter(([key]) => key !== "trialDays"));
    const parsed = parseForm(updatePlanFormSchema, form(withoutTrial));
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.patch).not.toHaveProperty("trialDays");
  });
});

describe("monthlyPriceSchema", () => {
  it("accepts whole centavos from R$ 1,00", () => {
    expect(monthlyPriceSchema.safeParse(100).success).toBe(true);
    for (const bad of [99, 0, 100.5, null, 100_000_001]) expect(monthlyPriceSchema.safeParse(bad).success, String(bad)).toBe(false);
  });
});
