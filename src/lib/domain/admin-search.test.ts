import { describe, expect, it } from "vitest";
import type { AdminSearchResult } from "@/lib/api/types";
import { groupAdminSearch, parseAdminSearch, searchDetailLabel, searchFieldLabel } from "./admin-search";

const result = (overrides: Partial<AdminSearchResult>): AdminSearchResult => ({
  kind: "store",
  label: "Teste",
  detail: null,
  tenant: { id: "t1", name: "Casa del Raro", status: "active" },
  store: { id: "s1", name: "Teste", slug: "teste" },
  matched: { field: "store_slug", value: "teste", exact: true },
  ...overrides,
});

describe("parseAdminSearch", () => {
  it("tells empty, too short and searchable apart", () => {
    expect(parseAdminSearch(undefined)).toEqual({ state: "empty", q: "" });
    expect(parseAdminSearch("   ")).toEqual({ state: "empty", q: "" });
    expect(parseAdminSearch(" a ")).toEqual({ state: "too_short", q: "a" });
    expect(parseAdminSearch("  casa   del raro ")).toEqual({ state: "ok", q: "casa del raro" });
    expect(parseAdminSearch(["te", "other"])).toEqual({ state: "ok", q: "te" });
  });

  it("never sends more than 100 characters", () => {
    expect(parseAdminSearch("x".repeat(150))).toEqual({ state: "ok", q: "x".repeat(100) });
  });
});

describe("groupAdminSearch", () => {
  it("groups by kind in a fixed order, keeps the API order inside a group and drops empty groups", () => {
    const groups = groupAdminSearch([
      result({ kind: "member", label: "b@x.com", matched: { field: "member_email", value: "b@x.com", exact: false } }),
      result({ label: "Exata" }),
      result({ kind: "tenant", label: "Casa", store: null }),
      result({ label: "Parcial", matched: { field: "store_name", value: "Parcial teste", exact: false } }),
    ]);
    expect(groups.map((group) => [group.kind, group.label, group.results.map((item) => item.label)])).toEqual([
      ["tenant", "Empresas", ["Casa"]],
      ["store", "Lojas", ["Exata", "Parcial"]],
      ["member", "Membros", ["b@x.com"]],
    ]);
    expect(groupAdminSearch([])).toEqual([]);
  });
});

describe("labels", () => {
  it("translates what matched, falling back to the raw field", () => {
    expect(searchFieldLabel("store_former_slug")).toBe("Slug antigo da loja");
    expect(searchFieldLabel("allowed_origin")).toBe("Origem permitida");
    expect(searchFieldLabel("something_new")).toBe("something_new");
  });

  it("translates the member role and the domain/order status", () => {
    expect(searchDetailLabel({ kind: "member", detail: "owner" })).toBe("Proprietário");
    expect(searchDetailLabel({ kind: "member", detail: "guest" })).toBe("guest");
    expect(searchDetailLabel({ kind: "domain", detail: "pending" })).not.toBe("pending");
    expect(searchDetailLabel({ kind: "order", detail: "paid" })).not.toBe("paid");
    expect(searchDetailLabel({ kind: "domain", detail: null })).toBeNull();
    expect(searchDetailLabel({ kind: "tenant", detail: "x" })).toBe("x");
  });
});
