import { describe, expect, it } from "vitest";
import type { Role } from "@/lib/api/types";
import { can, permissionsOf, PERMISSIONS } from "./permissions";
import { resolveTenant } from "./tenant";
import { isActivePath, visibleNav } from "@/lib/nav/items";

describe("can", () => {
  it("gives owners everything and admins everything except the AI-access switch", () => {
    for (const permission of PERMISSIONS) expect(can("owner", permission)).toBe(true);
    for (const permission of PERMISSIONS) expect(can("admin", permission), permission).toBe(permission !== "ai_access:manage");
    for (const role of ["operator", "support"] as Role[]) expect(can(role, "ai_access:manage")).toBe(false);
  });

  it("lets operators work on catalog, customers, orders and shipments but not manage", () => {
    expect(can("operator", "orders:write")).toBe(true);
    expect(can("operator", "catalog:write")).toBe(true);
    expect(can("operator", "stores:manage")).toBe(false);
    expect(can("operator", "payments:manage")).toBe(false);
    expect(can("operator", "billing:manage")).toBe(false);
    expect(can("operator", "team:manage")).toBe(false);
    expect(can("operator", "channels:manage")).toBe(false);
  });

  it("lets only owners and admins export and erase a customer's personal data (privacy:manage)", () => {
    expect(can("owner", "privacy:manage")).toBe(true);
    expect(can("admin", "privacy:manage")).toBe(true);
    expect(can("operator", "privacy:manage")).toBe(false);
    expect(can("support", "privacy:manage")).toBe(false);
  });

  it("limits support to reading, shipments and conversations", () => {
    expect(permissionsOf("support")).toEqual(["read", "shipments:write", "conversations:write"]);
  });
});

describe("resolveTenant", () => {
  const tenants = [
    { tenantId: "t1", tenantName: "Um", role: "owner" as const },
    { tenantId: "t2", tenantName: "Dois", role: "support" as const },
  ];

  it("uses the cookie when the user belongs to that tenant", () => {
    expect(resolveTenant(tenants, "t2")?.tenantId).toBe("t2");
  });

  it("ignores a cookie for a tenant the user does not belong to", () => {
    expect(resolveTenant(tenants, "other")?.tenantId).toBe("t1");
    expect(resolveTenant(tenants, undefined)?.tenantId).toBe("t1");
  });

  it("returns null without tenants (onboarding)", () => {
    expect(resolveTenant([], "t1")).toBeNull();
  });
});

describe("navigation", () => {
  const hrefs = (role: Role) => visibleNav(role).flatMap((group) => group.items.map((item) => item.href));

  it("shows every section to an owner", () => {
    expect(hrefs("owner")).toEqual([
      "/", "/orders", "/products", "/customers", "/reviews", "/stores", "/analytics", "/channels", "/agents", "/conversations",       "/order-requests", "/team", "/activity", "/settings/billing", "/settings/ai-access",
    ]);
  });

  it("shows the AI screens to owners only, and 'Conectar IA' only while AI access is on", () => {
    expect(hrefs("owner")).not.toContain("/settings/connect-ai");
    expect(visibleNav("owner", { aiConnect: false }).flatMap((group) => group.items.map((item) => item.href))).not.toContain("/settings/connect-ai");
    const on = visibleNav("owner", { aiConnect: true }).flatMap((group) => group.items.map((item) => item.href));
    expect(on).toEqual([...hrefs("owner"), "/settings/connect-ai"]);
    for (const role of ["admin", "operator", "support"] as const) {
      const all = visibleNav(role, { aiConnect: true }).flatMap((group) => group.items.map((item) => item.href));
      expect(all, role).not.toContain("/settings/ai-access");
      expect(all, role).not.toContain("/settings/connect-ai");
    }
  });

  it("shows the analytics page to every role (it only needs `read`)", () => {
    for (const role of ["owner", "admin", "operator", "support"] as const) expect(hrefs(role), role).toContain("/analytics");
  });

  it("shows the activity log only to roles with audit:read, and hides refunds from operators and support", () => {
    expect(hrefs("admin")).toContain("/activity");
    for (const role of ["operator", "support"] as const) {
      expect(hrefs(role)).not.toContain("/activity");
      expect(can(role, "audit:read")).toBe(false);
      expect(can(role, "orders:refund")).toBe(false);
    }
    for (const role of ["owner", "admin"] as const) {
      expect(can(role, "orders:refund")).toBe(true);
      expect(can(role, "audit:read")).toBe(true);
    }
  });

  it("hides sections a role cannot use", () => {
    const operator = hrefs("operator");
    expect(operator).not.toContain("/settings/billing");
    expect(operator).not.toContain("/channels");
    expect(operator).toContain("/conversations");
    expect(hrefs("support")).toContain("/team");
  });

  it("matches active paths by prefix, except the home", () => {
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/orders/123", "/")).toBe(false);
    expect(isActivePath("/orders/123", "/orders")).toBe(true);
    expect(isActivePath("/orders-archive", "/orders")).toBe(false);
    expect(isActivePath("/settings/billing", "/settings/billing")).toBe(true);
  });
});
