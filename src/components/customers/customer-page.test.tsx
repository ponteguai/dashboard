// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { Customer } from "@/lib/api/types";

const api = vi.hoisted(() => ({ get: vi.fn(), listOrders: vi.fn() }));
const session = vi.hoisted(() => ({ permissions: new Set<string>() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/app/(dashboard)/customers/actions", () => ({ createCustomerAction: vi.fn(), updateCustomerAction: vi.fn(), eraseCustomerAction: vi.fn() }));
vi.mock("@/lib/api/customers", () => ({ customers: { get: api.get } }));
vi.mock("@/lib/api/orders", () => ({ orders: { list: api.listOrders } }));
vi.mock("@/lib/api/load", () => ({ orNotFound: <T,>(promise: Promise<T>) => promise }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => ({ tenant: { tenantId: "tenant-1" }, can: (permission: string) => session.permissions.has(permission) }) }));
vi.mock("@/components/customers/customer-form", () => ({ CustomerForm: () => <div data-testid="customer-form" /> }));
vi.mock("@/components/orders/orders-table", () => ({ OrdersTable: () => <div data-testid="orders-table" /> }));

import CustomerPage from "@/app/(dashboard)/customers/[id]/page";

const ID = "44444444-4444-4444-8444-444444444444";
const customer = (over: Partial<Customer> = {}): Customer => ({
  id: ID,
  tenantId: "tenant-1",
  name: "Maria Souza",
  phone: "+5511912345678",
  email: "maria@exemplo.com",
  kind: "retail",
  erasedAt: null,
  createdAt: "2026-12-01T12:00:00.000Z",
  ...over,
});
const open = async (current: Customer, orderStatuses: string[] = []) => {
  api.get.mockResolvedValue(current);
  api.listOrders.mockResolvedValue({ items: orderStatuses.map((status) => ({ status })), total: orderStatuses.length });
  render(await CustomerPage({ params: Promise.resolve({ id: ID }) }));
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("customer page and privacy (LGPD)", () => {
  it("shows the Privacidade (LGPD) card only to people with privacy:manage", async () => {
    session.permissions = new Set(["read", "customers:write"]);
    await open(customer());
    expect(screen.getByTestId("customer-form")).toBeTruthy();
    expect(screen.queryByText("Privacidade (LGPD)")).toBeNull();
    cleanup();

    session.permissions = new Set(["read", "customers:write", "privacy:manage"]);
    await open(customer());
    expect(screen.getByText("Privacidade (LGPD)")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Exportar dados" })).toBeTruthy();
  });

  it("blocks the erasure up front when the loaded orders include one in progress", async () => {
    session.permissions = new Set(["read", "privacy:manage"]);
    await open(customer(), ["completed", "paid", "cancelled", "in_fulfillment"]);
    expect(screen.getByText("Há pedidos em andamento")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Excluir dados pessoais" })).toHaveProperty("disabled", true);
  });

  it("for an erased customer: tells when, hides the edit form and the privacy actions, keeps the orders", async () => {
    session.permissions = new Set(["read", "customers:write", "privacy:manage"]);
    await open(customer({ name: "Cliente removido", phone: null, email: null, erasedAt: "2026-12-10T15:00:00.000Z" }));
    expect(screen.getByRole("heading", { name: "Cliente removido" })).toBeTruthy();
    expect(screen.getByText(/Os dados pessoais deste cliente foram removidos em 10\/12\/2026/)).toBeTruthy();
    expect(screen.getByText("Dados removidos")).toBeTruthy();
    expect(screen.queryByTestId("customer-form")).toBeNull();
    expect(screen.queryByText("Privacidade (LGPD)")).toBeNull();
    expect(screen.queryByRole("button", { name: "Exportar dados" })).toBeNull();
    expect(screen.getByTestId("orders-table")).toBeTruthy();
  });
});
