import { readdirSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({ pathname: "/admin" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));

import { ADMIN_NAV_GROUPS, AdminNav, isAdminActive } from "./admin-nav";

const hrefs = ADMIN_NAV_GROUPS.flatMap((group) => group.items.map((item) => item.href));

describe("back-office sidebar", () => {
  it("links every section of /admin exactly once (the global search page is reached from the top bar)", () => {
    const sections = readdirSync(path.join(process.cwd(), "src", "app", "admin"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== "search")
      .map((entry) => `/admin/${entry.name}`);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect([...hrefs].sort()).toEqual(["/admin", ...sections].sort());
  });

  it("matches the overview exactly and the other sections with their sub-routes", () => {
    expect(isAdminActive("/admin", "/admin")).toBe(true);
    expect(isAdminActive("/admin/tenants", "/admin")).toBe(false);
    expect(isAdminActive("/admin/tenants/abc", "/admin/tenants")).toBe(true);
    expect(isAdminActive("/admin/tenants-x", "/admin/tenants")).toBe(false);
  });

  it("marks only the current section and keeps the accessible name the e2e specs rely on", () => {
    navigation.pathname = "/admin/billing/some-period";
    const html = renderToStaticMarkup(<AdminNav />);
    expect(html).toContain('aria-label="Seções da administração"');
    const current = html.split("<a ").filter((link) => link.includes('aria-current="page"'));
    expect(current).toHaveLength(1);
    expect(current[0]).toContain('href="/admin/billing"');
    for (const group of ["Empresas", "WhatsApp e IA", "Financeiro", "Operação"]) expect(html).toContain(group);
  });
});
