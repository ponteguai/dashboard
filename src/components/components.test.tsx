import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { OrdersTable } from "@/components/orders/orders-table";
import { OrderAddressCard } from "@/components/orders/order-address-card";
import { UsageMeter } from "@/components/billing/usage-meter";
import { ShipmentCard } from "@/components/orders/shipment-card";
import { StatusBadge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { Pagination, rangeLabel } from "@/components/ui/pagination";
import type { PageInfo } from "@/lib/domain/pagination";
import type { Order, Shipment } from "@/lib/api/types";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("StatusBadge", () => {
  it("renders the pt-BR label", () => {
    expect(html(<StatusBadge kind="order" status="in_fulfillment" />)).toContain("Em envio");
    expect(html(<StatusBadge kind="shipment" status="in_transit" />)).toContain("Em trânsito");
    expect(html(<StatusBadge kind="domain" status="failed" />)).toContain("Falhou");
  });
});

describe("Pagination", () => {
  const info = (overrides: Partial<PageInfo>): PageInfo => ({
    page: 1,
    pageSize: 25,
    count: 25,
    from: 1,
    to: 25,
    total: 137,
    totalPages: 6,
    hasPrev: false,
    hasNext: true,
    outOfRange: false,
    ...overrides,
  });

  it("renders nothing for an empty first page", () => {
    expect(html(<Pagination basePath="/orders" searchParams={{}} info={info({ count: 0, from: 0, to: 0, total: 0, totalPages: 1, hasNext: false })} />)).toBe("");
  });

  it("shows 'Mostrando X–Y de N' with the real total, in pt-BR number format", () => {
    const markup = html(<Pagination basePath="/orders" searchParams={{}} info={info({ page: 2, from: 26, to: 50, total: 1370, totalPages: 55, hasPrev: true })} />);
    expect(markup).toContain("Mostrando 26–50 de 1.370");
    expect(markup).toContain("Página 2 de 55");
  });

  it("falls back to a range without total when the header is missing", () => {
    expect(rangeLabel({ from: 1, to: 25, total: null, hasNext: true })).toBe("Mostrando 1–25 (há mais resultados)");
    expect(rangeLabel({ from: 26, to: 40, total: null, hasNext: false })).toBe("Mostrando 26–40");
    expect(rangeLabel({ from: 7, to: 7, total: 7, hasNext: false })).toBe("Mostrando 7 de 7");
    const markup = html(<Pagination basePath="/orders" searchParams={{}} info={info({ total: null, totalPages: null })} />);
    expect(markup).toContain("Página 1");
    expect(markup).not.toContain(" de 6");
  });

  it("keeps filters and the page size in the links and disables unavailable directions", () => {
    const markup = html(
      <Pagination basePath="/orders" searchParams={{ status: "paid", q: "ana", pageSize: "50", page: "2" }} info={info({ page: 2, pageSize: 50, hasPrev: true, hasNext: false, from: 51, to: 60, count: 10, total: 60, totalPages: 2 })} />,
    );
    expect(markup).toContain('href="/orders?status=paid&amp;q=ana&amp;pageSize=50"'); // previous = page 1 (param dropped)
    expect(markup).toMatch(/<span aria-disabled="true"[^>]*>[\s\S]*Próxima/); // no next page: not a link at all
    expect(markup).not.toContain("page=3");
  });

  it("offers the page sizes as links that reset the page and keep the search", () => {
    const markup = html(<Pagination basePath="/products" searchParams={{ q: "cabo", page: "3" }} info={info({ page: 3, hasPrev: true })} />);
    expect(markup).toContain('href="/products?q=cabo&amp;pageSize=10"');
    expect(markup).toContain('href="/products?q=cabo"'); // 25 is the default: no param
    expect(markup).toContain('href="/products?q=cabo&amp;pageSize=100"');
    expect(markup).toMatch(/aria-current="true"[^>]*>25</);
  });

  it("hides the page-size choice for a short list and the steps for a single page", () => {
    const markup = html(<Pagination basePath="/orders" searchParams={{}} info={info({ count: 5, to: 5, total: 5, totalPages: 1, hasNext: false })} />);
    expect(markup).toContain("Mostrando 1–5 de 5");
    expect(markup).not.toContain("Por página");
    expect(markup).not.toContain("Próxima");
  });

  it("links back to the last page when the requested page does not exist anymore", () => {
    const markup = html(<Pagination basePath="/orders" searchParams={{ page: "9" }} info={info({ page: 9, count: 0, from: 0, to: 0, total: 35, totalPages: 2, hasPrev: true, hasNext: false, outOfRange: true })} />);
    expect(markup).toContain("Ir para a última página");
    expect(markup).toContain('href="/orders?page=2"');
    expect(markup).toContain("Nenhum resultado nesta página");
  });
});

describe("DataTable", () => {
  it("renders the empty state when there are no rows", () => {
    expect(html(<DataTable caption="x" columns={[]} rows={[]} rowKey={() => "k"} empty={<p>Nada aqui</p>} />)).toBe("<p>Nada aqui</p>");
  });
});

describe("OrdersTable", () => {
  it("shows reference, customer, store, status and money in pt-BR", () => {
    const markup = html(
      <OrdersTable
        orders={[
          {
            id: "3f2a9c1e-1111-4222-8333-444455556666",
            storeId: "s",
            storeName: "Loja Centro",
            customerId: "c",
            customerName: "Ana Souza",
            status: "pending_payment",
            totalCents: 123456,
            refundedCents: 0,
            isTest: false,
            paidAt: null,
            createdAt: "2026-12-05T20:42:00Z",
          },
        ]}
      />,
    );
    expect(markup).toContain("#3F2A9C1E");
    expect(markup).toContain("Ana Souza");
    expect(markup).toContain("Loja Centro");
    expect(markup).toContain("Aguardando pagamento");
    expect(markup).toContain("R$ 1.234,56");
    expect(markup).toContain("05/12/2026 17:42");
  });
});

describe("OrderAddressCard", () => {
  const address = { recipientName: "Maria da Silva", postalCode: "01310100", street: "Avenida Paulista", number: "1578", complement: null, neighborhood: "Bela Vista", city: "São Paulo", state: "SP" };

  it("shows the address like a label and explains when the order is locked", () => {
    const markup = html(<OrderAddressCard orderId="o" address={address} notes={null} customerName="Ana" canWrite open={false} />);
    expect(markup).toContain("Maria da Silva");
    expect(markup).toContain("Avenida Paulista, 1578");
    expect(markup).toContain("São Paulo - SP");
    expect(markup).toContain("CEP 01310-100");
    expect(markup).toContain("Copiar endereço");
    expect(markup).toContain("não podem mais ser alterados");
    expect(markup).toMatch(/<button[^>]*disabled[^>]*>.*Editar/);
  });

  it("handles orders without an address and hides editing from read-only roles", () => {
    const markup = html(<OrderAddressCard orderId="o" address={null} notes={null} customerName={null} canWrite={false} open />);
    expect(markup).toContain("Sem endereço de entrega");
    expect(markup).not.toContain("Informar endereço");
    expect(markup).not.toContain("Copiar endereço");
  });
});

describe("UsageMeter", () => {
  it("exposes the usage as an accessible progress bar and flags the limit", () => {
    const full = html(<UsageMeter label="Lojas" used={3} limit={3} />);
    expect(full).toContain('role="progressbar"');
    expect(full).toContain('aria-valuenow="3"');
    expect(full).toContain('aria-valuemax="3"');
    expect(full).toContain("Limite atingido");
    const unlimited = html(<UsageMeter label="Membros da equipe" used={4} limit={null} />);
    expect(unlimited).toContain("4 de Ilimitado");
    expect(unlimited).not.toContain("Limite atingido");
    const monthly = html(<UsageMeter label="Respostas da IA no mês" used={50} limit={50} fullText="Limite do mês atingido." upgradeHref="#planos" />);
    expect(monthly).toContain("Limite do mês atingido.");
    expect(monthly).toContain('href="#planos"');
  });
});

describe("ShipmentCard", () => {
  const order: Pick<Order, "id" | "items"> = { id: "o", items: [{ id: "i1", productId: null, description: "Camiseta azul", quantity: 3, unitPriceCents: 1000 }] };
  const shipment: Shipment = {
    id: "s1",
    status: "delivered",
    carrier: "Jadlog",
    carrierCode: "jadlog",
    trackingCode: "JD123456789",
    trackingUrl: "https://www.jadlog.com.br/jadlog/tracking?cte=JD123456789",
    estimatedDeliveryDate: "2026-12-24",
    contactName: "Maria",
    contactPhone: "+55 11 91234-5678",
    notes: null,
    items: [{ orderItemId: "i1", quantity: 2 }],
    createdAt: "2026-12-01T10:00:00Z",
    updatedAt: "2026-12-02T10:00:00Z",
  };

  it("summarizes what ships, carrier, tracking and estimate; final shipments are read-only", () => {
    const markup = html(<ShipmentCard order={order} shipment={shipment} number={2} canEdit />);
    expect(markup).toContain("Envio 2");
    expect(markup).toContain("Entregue");
    expect(markup).toContain("Camiseta azul");
    expect(markup).toContain("× 2");
    expect(markup).toContain("Jadlog");
    expect(markup).toContain("JD123456789");
    expect(markup).toContain("24/12/2026");
    expect(markup).toContain("não podem mais ser alterados");
    expect(markup).not.toContain("Salvar envio");
  });
});
