import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  listOrders: vi.fn(),
  summary: vi.fn(),
  storeList: vi.fn(),
}));

// Server Actions and client-only hooks are not exercised here: only the first (static) markup is rendered
vi.mock("@/app/(dashboard)/stores/actions", () => ({ savePaymentCredentialsAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/orders", () => ({ orders: { list: mocks.listOrders } }));
vi.mock("@/lib/api/stores", () => ({ stores: { list: mocks.storeList } }));
vi.mock("@/lib/api/summary", () => ({ getDashboardSummary: mocks.summary }));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ tenant: { tenantId: "t1", tenantName: "Loja & Cia" }, can: () => true }),
}));

import HomePage from "@/app/(dashboard)/page";
import OrdersPage from "@/app/(dashboard)/orders/page";
import { PaymentsPanel } from "@/components/stores/payments-panel";
import { StoreTestBanner, TestModeBadge } from "@/components/stores/test-mode-banner";
import type { CredentialStatus, DashboardSummary } from "@/lib/api/types";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const credentials = (over: Partial<CredentialStatus> = {}): CredentialStatus => ({
  configured: true,
  provider: "pagarme",
  mode: "test",
  publicKey: "pk_test_abc",
  webhookUsername: "wh_123",
  updatedAt: "2026-12-07T15:00:00.000Z",
  ...over,
});

describe("PaymentsPanel mode", () => {
  it("shows the amber sandbox badge next to 'Configurado' and explains test mode", () => {
    const markup = html(<PaymentsPanel storeId="s1" status={credentials({ mode: "test" })} canManage />);
    expect(markup).toContain("Configurado");
    expect(markup).toContain("Chave de teste (sandbox)");
    expect(markup).toContain("Esta loja está em modo de teste");
    expect(markup).toContain("Os pedidos feitos na loja ficam marcados como “Teste”");
    expect(markup).toContain("NÃO entram no faturamento");
    expect(markup).toContain("[TESTE]");
    expect(markup).toContain("sk_test_");
  });

  it("shows the green production badge and no test explanation for a live key", () => {
    const markup = html(<PaymentsPanel storeId="s1" status={credentials({ mode: "live" })} canManage />);
    expect(markup).toContain("Chave de produção");
    expect(markup).not.toContain("Esta loja está em modo de teste");
  });

  it("claims no mode when there is none (not configured, or an older API) and never prints a key", () => {
    for (const status of [credentials({ configured: false, mode: null }), credentials({ mode: null }), null]) {
      const markup = html(<PaymentsPanel storeId="s1" status={status} canManage />);
      expect(markup).not.toContain("Chave de teste (sandbox)");
      expect(markup).not.toContain("Chave de produção");
    }
    expect(html(<PaymentsPanel storeId="s1" status={credentials()} canManage />)).not.toMatch(/sk_(test|live)_[A-Za-z0-9]{6}/);
  });
});

describe("store test mode banner", () => {
  it("renders the persistent badge only for test stores", () => {
    expect(html(<TestModeBadge paymentsMode="test" />)).toContain("Modo de teste");
    expect(html(<TestModeBadge paymentsMode="live" />)).toBe("");
    expect(html(<TestModeBadge paymentsMode="none" />)).toBe("");
  });

  it("uses the stronger wording when buyers can reach the store, and links to the Pagamentos tab when allowed", () => {
    const strong = html(<StoreTestBanner level="strong" paymentsHref="/stores/s1?tab=payments" />);
    expect(strong).toContain("Esta loja ainda usa chave de teste: compras reais não serão cobradas");
    expect(strong).toContain('href="/stores/s1?tab=payments"');
    const plain = html(<StoreTestBanner level="test" />);
    expect(plain).toContain("Modo de teste");
    expect(plain).not.toContain("compras reais não serão cobradas");
    expect(plain).not.toContain("href=");
  });
});

describe("orders list filter", () => {
  beforeEach(() => {
    mocks.listOrders.mockResolvedValue({ items: [], total: 80 });
    mocks.storeList.mockResolvedValue([]);
  });

  it("reads ?test= into the control and the API call, and keeps it (with the search) in the pagination links", async () => {
    mocks.listOrders.mockResolvedValue({
      items: Array.from({ length: 26 }, (_, index) => ({
        id: `3f2a9c1e-1111-4222-8333-${String(index).padStart(12, "0")}`,
        storeId: "s",
        storeName: "Loja",
        customerId: "c",
        customerName: "Ana",
        status: "paid",
        totalCents: 1000,
        refundedCents: 0,
        isTest: true,
        paidAt: null,
        createdAt: "2026-12-05T20:42:00Z",
      })),
      total: 80,
    });
    const markup = html(await OrdersPage({ searchParams: Promise.resolve({ test: "only", q: "ana", page: "2" }) }));
    expect(mocks.listOrders).toHaveBeenCalledWith("t1", expect.objectContaining({ test: "only", q: "ana", offset: 25 }));
    expect(markup).toMatch(/<option value="only" selected/);
    expect(markup).toContain("Pedidos: só de teste");
    expect(markup).toContain(">Teste<");
    expect(markup).toContain("Mostrando 26–50 de 80"); // X-Total-Count follows the filter
    expect(markup).toMatch(/href="\/orders\?[^"]*test=only/);
    expect(markup).toMatch(/href="\/orders\?[^"]*q=ana/);
    expect(markup).toContain("Limpar"); // a test filter counts as an active filter
  });

  it("defaults to all (no ?test= sent) and ignores junk", async () => {
    for (const test of [undefined, "bogus"]) {
      mocks.listOrders.mockClear();
      const markup = html(await OrdersPage({ searchParams: Promise.resolve(test ? { test } : {}) }));
      expect(mocks.listOrders.mock.calls[0]![1].test).toBeUndefined();
      expect(markup).toMatch(/<option value="all" selected/);
      expect(markup).not.toContain("Limpar");
    }
  });
});

describe("home summary", () => {
  const summary = (testOrders: number): DashboardSummary => ({
    orders: { byStatus: { pending_payment: 0, paid: 2, in_fulfillment: 0, completed: 1, cancelled: 0 }, awaitingShipment: 2, testOrders },
    revenue: { todayCents: 10000, monthCents: 50000, previousMonthCents: 0 },
    pendingOrderRequests: 0,
    conversationsWithStaff: 0,
  });

  beforeEach(() => {
    mocks.listOrders.mockResolvedValue({ items: [], total: 0 });
  });

  it("links the test orders left out of the live revenue to the filtered list", async () => {
    mocks.summary.mockResolvedValue(summary(3));
    const markup = html(await HomePage());
    expect(markup).toContain("3 pedidos de teste não incluídos");
    expect(markup).toContain('href="/orders?test=only"');
    expect(markup).toContain("R$ 500,00");
  });

  it("says nothing when there are no test orders", async () => {
    mocks.summary.mockResolvedValue(summary(0));
    const markup = html(await HomePage());
    expect(markup).not.toContain("de teste não incluído");
    expect(markup).not.toContain("test=only");
  });
});
