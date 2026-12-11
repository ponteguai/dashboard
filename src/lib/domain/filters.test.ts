import { describe, expect, it } from "vitest";
import { validateFilters, type FilterRule } from "./filters";

const rules: FilterRule[] = [
  { kind: "uuid", field: "tenantId", label: "Empresa" },
  { kind: "pattern", field: "entityId", label: "ID da entidade", pattern: "[A-Za-z0-9._:\\-]{1,80}", message: "use apenas letras, números e . _ : -" },
  { kind: "dateRange", from: "from", to: "to" },
];

describe("validateFilters", () => {
  it("accepts empty filters and valid values", () => {
    expect(validateFilters({}, rules)).toEqual({});
    expect(validateFilters({ tenantId: "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f", entityId: "order:1.a_b-c", from: "2026-12-01", to: "2026-12-01" }, rules)).toEqual({});
  });

  it("names the field that is wrong", () => {
    const errors = validateFilters({ tenantId: "abc", entityId: "a b", from: "2026-12-10", to: "2026-12-01" }, rules);
    expect(Object.keys(errors).sort()).toEqual(["entityId", "from", "tenantId"]);
    expect(errors.tenantId).toContain("UUID");
    expect(errors.entityId).toContain("use apenas");
  });

  it("anchors the pattern to the whole value", () => {
    expect(validateFilters({ entityId: "ok value" }, rules).entityId).toBeDefined();
  });
});
