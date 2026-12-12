import { describe, expect, it } from "vitest";
import { parseForm } from "@/lib/actions/form";
import { fail } from "@/lib/actions/result";
import type { AdminPlan } from "@/lib/api/types";
import { grantPlanFormSchema } from "@/lib/schemas/plan-grants";
import { addYears, explainGrantFailure, grantablePlans, grantedPlanText, grantExpiryFromDay, grantUntilText, planGrantStatusMeta, planSourceMeta, todayInBrazil } from "./plan-grants";

const TENANT = "0b0e4a3c-1c3f-4f4e-9a55-0d2f7a9f1111";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

describe("plan grant helpers", () => {
  it("label the plan source and the grant status", () => {
    expect(planSourceMeta("grant")).toEqual({ label: "Concedido", tone: "info" });
    expect(planSourceMeta("subscription").label).toBe("Assinatura");
    expect(planSourceMeta("default").label).toBe("Padrão");
    expect(planGrantStatusMeta("revoked")).toEqual({ label: "Revogada", tone: "warning" });
    expect(planGrantStatusMeta("other")).toEqual({ label: "other", tone: "neutral" });
  });

  it("only offer active, non-default plans", () => {
    const plan = (key: string, over: Partial<AdminPlan> = {}) => ({ key, isDefault: false, status: "active", ...over }) as AdminPlan;
    expect(grantablePlans([plan("default", { isDefault: true }), plan("pro"), plan("old", { status: "archived" })]).map((p) => p.key)).toEqual(["pro"]);
  });

  it("work with the Brazilian calendar day (UTC-3)", () => {
    expect(todayInBrazil(new Date("2026-12-12T02:30:00Z"))).toBe("2026-12-11");
    expect(todayInBrazil(new Date("2026-12-12T03:00:00Z"))).toBe("2026-12-12");
    expect(grantExpiryFromDay("2026-12-31")).toBe("2026-12-31T23:59:59-03:00");
    expect(addYears("2026-12-11", 5)).toBe("2031-12-11");
    expect(addYears("2028-02-29", 1)).toBe("2029-02-28");
  });

  it("describe the end of a grant, in the tenant's own words too", () => {
    expect(grantUntilText("2026-12-31T23:59:59-03:00")).toBe("até 31/12/2026");
    expect(grantUntilText(null)).toBe("sem data de término");
    expect(grantedPlanText("2026-12-31T23:59:59-03:00")).toBe("Plano concedido pela plataforma até 31/12/2026");
    expect(grantedPlanText(null)).toBe("Plano concedido pela plataforma, sem data de término");
  });

  it("translate the API's validation messages next to the field", () => {
    const explained = explainGrantFailure(fail("Dados inválidos.", { detail: "archived plans cannot be granted" }));
    expect(explained.error).toBe("Planos arquivados não podem ser concedidos.");
    expect(explained.fieldErrors?.planKey).toBe(explained.error);
    expect(explainGrantFailure(fail("x", { detail: "expiresAt must be in the future" })).fieldErrors?.expiresOn).toMatch(/futura/);
    const other = fail("Erro", { detail: "something else" });
    expect(explainGrantFailure(other)).toBe(other);
  });
});

describe("grantPlanFormSchema", () => {
  const now = new Date("2026-12-11T15:00:00Z");
  const parse = (fields: Record<string, string>) => parseForm(grantPlanFormSchema(now), form({ tenantId: TENANT, planKey: "pro", reason: "  Parceria   Casa del Raro ", ...fields }));

  it("builds the API body: end of the chosen day in Brazil, or no expiry when blank", () => {
    expect(parse({ expiresOn: "2027-01-31" })).toEqual({
      success: true,
      data: { tenantId: TENANT, input: { planKey: "pro", reason: "Parceria Casa del Raro", expiresAt: "2027-01-31T23:59:59-03:00" } },
    });
    expect(parse({ expiresOn: "" })).toEqual({ success: true, data: { tenantId: TENANT, input: { planKey: "pro", reason: "Parceria Casa del Raro" } } });
    expect(parse({ expiresOn: "2026-12-11" }).success).toBe(true);
  });

  it("refuses a past day, a day more than 5 years ahead, a missing plan and a short reason", () => {
    const errors = (fields: Record<string, string>): Record<string, string> => {
      const result = parse(fields);
      return result.success ? {} : (result.failure.fieldErrors ?? {});
    };
    expect(errors({ expiresOn: "2026-12-10" }).expiresOn).toMatch(/hoje ou uma data futura/);
    expect(errors({ expiresOn: "2031-12-12" }).expiresOn).toMatch(/5 anos/);
    expect(errors({ expiresOn: "2026-02-30" }).expiresOn).toMatch(/data válida/);
    expect(errors({ planKey: "" }).planKey).toBeDefined();
    expect(errors({ reason: "ok" }).reason).toMatch(/pelo menos 3/);
    expect(errors({ tenantId: "x" }).tenantId).toBeDefined();
  });
});
