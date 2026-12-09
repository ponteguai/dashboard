import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The dialog imports a Server Action; only its initial (closed) markup is rendered here
vi.mock("@/app/(dashboard)/orders/refund-actions", () => ({ createRefundAction: vi.fn() }));
vi.mock("@/app/admin/refund-actions", () => ({ resolveRefundAction: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AuditList } from "@/components/audit/audit-list";
import { GmvChart } from "@/components/admin/gmv-chart";
import { SuspendedBanner, SuspendedScreen } from "@/components/layout/suspended";
import { OrdersTable } from "@/components/orders/orders-table";
import { RefundDialog } from "@/components/orders/refund-dialog";
import { ResolveRefundDialog } from "@/components/admin/resolve-refund-dialog";
import { RefundsCard } from "@/components/orders/refunds-card";
import { ShipmentFields } from "@/components/orders/shipment-fields";
import { ShipmentTimeline } from "@/components/orders/shipment-timeline";
import type { AuditLog, Carrier, OrderSummary, Refund, ShipmentEvent } from "@/lib/api/types";
import { gmvBars } from "@/lib/domain/admin";
import { refundSummary } from "@/lib/domain/refunds";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const U1 = "11111111-1111-4111-8111-111111111111";

const refund = (over: Partial<Refund> = {}): Refund => ({
  id: "r1",
  orderId: U1,
  amountCents: 3000,
  reason: "customer_request",
  note: null,
  status: "succeeded",
  source: "gateway",
  chargeRef: null,
  gatewayRef: null,
  failureCode: null,
  failureMessage: null,
  requestedBy: null,
  createdAt: "2026-12-07T15:00:00.000Z",
  updatedAt: "2026-12-07T15:00:00.000Z",
  ...over,
});

describe("RefundsCard", () => {
  it("shows paid, refunded and net, with the partial badge and the history", () => {
    const refunds = [refund({ note: "Cliente ligou" }), refund({ id: "r2", amountCents: 500, status: "failed", failureMessage: "Gateway recusou" }), refund({ id: "r3", amountCents: 700, status: "pending" })];
    const output = html(<RefundsCard summary={refundSummary({ totalCents: 10000, refundedCents: 3000 }, refunds)} refunds={refunds} />);
    expect(output).toContain("Reembolsado em parte");
    expect(output).toMatch(/Pago[\s\S]*R\$\s*100,00/);
    expect(output).toMatch(/Líquido[\s\S]*R\$\s*70,00/);
    expect(output).toContain("Em processamento");
    expect(output).toContain("Cliente ligou");
    expect(output).toContain("Gateway recusou");
    expect(output).toContain("Aguardando a confirmação do Pagar.me");
    expect(output).toContain("Histórico de reembolsos");
  });

  it("says so when nothing was refunded", () => {
    const output = html(<RefundsCard summary={refundSummary({ totalCents: 10000, refundedCents: 0 })} refunds={[]} />);
    expect(output).toContain("Nenhum reembolso neste pedido.");
    expect(output).not.toContain("Reembolsado em parte");
  });

  it("flags a fully refunded order", () => {
    expect(html(<RefundsCard summary={refundSummary({ totalCents: 5000, refundedCents: 5000 })} refunds={[refund({ amountCents: 5000 })]} />)).toContain(">Reembolsado<");
  });
});

describe("RefundDialog trigger", () => {
  it("is enabled while something is left to refund and disabled with an explanation otherwise", () => {
    const open = html(<RefundDialog orderId={U1} reference="ABC12345" remainingCents={7000} />);
    expect(open).toContain("Reembolsar");
    expect(open).not.toMatch(/ disabled(=""|>)/);
    const closed = html(<RefundDialog orderId={U1} reference="ABC12345" remainingCents={0} />);
    expect(closed).toMatch(/ disabled(=""|>)/);
    expect(closed).toContain("Não há mais valor a reembolsar");
  });
});

describe("ResolveRefundDialog trigger", () => {
  it("renders an accessible 'Resolver' button naming the refund; the warning only appears when opened", () => {
    const output = html(<ResolveRefundDialog refundId={U1} orderReference="ABC12345" amountCents={6000} />);
    expect(output).toContain("Resolver");
    expect(output).toMatch(/o reembolso de R\$\s*60,00 do pedido ABC12345/);
    expect(output).not.toContain("Verifique no painel da Pagar.me");
  });
});

describe("OrdersTable with refunds", () => {
  const order = (over: Partial<OrderSummary>): OrderSummary => ({
    id: U1,
    storeId: "s",
    storeName: "Loja",
    customerId: "c",
    customerName: "Maria",
    status: "paid",
    totalCents: 10000,
    refundedCents: 0,
    isTest: false,
    paidAt: "2026-12-07T15:00:00.000Z",
    createdAt: "2026-12-07T14:00:00.000Z",
    ...over,
  });

  it("shows the refund badge and the net from the list's own refundedCents", () => {
    const partial = html(<OrdersTable orders={[order({ refundedCents: 3000 })]} />);
    expect(partial).toContain("Reembolsado em parte");
    expect(partial).toMatch(/líquido[\s\S]*R\$\s*70,00/);
    expect(html(<OrdersTable orders={[order({ refundedCents: 10000 })]} />)).toContain("Reembolsado");
    const plain = html(<OrdersTable orders={[order({})]} />);
    expect(plain).not.toContain("Reembolsado");
    expect(plain).not.toContain("líquido");
  });

  it("stays tolerant of an older API that omits the field", () => {
    const { refundedCents: _omitted, ...legacy } = order({});
    const output = html(<OrdersTable orders={[legacy as OrderSummary]} />);
    expect(output).not.toContain("Reembolsado");
    expect(output).not.toContain("líquido");
  });

  it("marks test orders with a 'Teste' badge and leaves live orders (and rows without the flag) unmarked", () => {
    expect(html(<OrdersTable orders={[order({ isTest: true })]} />)).toContain(">Teste<");
    expect(html(<OrdersTable orders={[order({})]} />)).not.toContain(">Teste<");
    const { isTest: _omitted, ...legacy } = order({});
    expect(html(<OrdersTable orders={[legacy as OrderSummary]} />)).not.toContain(">Teste<");
  });
});

describe("ShipmentTimeline", () => {
  const event = (over: Partial<ShipmentEvent>): ShipmentEvent => ({
    id: "e1",
    shipmentId: "s1",
    occurredAt: "2026-12-07T15:00:00.000Z",
    status: null,
    description: "Objeto postado",
    location: "Foz do Iguaçu/PR",
    source: "manual",
    externalId: null,
    visibleToBuyer: true,
    createdAt: "2026-12-07T15:00:00.000Z",
    ...over,
  });

  it("lists newest first with source badges and the buyer visibility", () => {
    const output = html(
      <ShipmentTimeline
        events={[event({}), event({ id: "e2", occurredAt: "2026-12-08T10:00:00.000Z", description: "Saiu para entrega", source: "webhook:correios", visibleToBuyer: false, status: "in_transit", location: null })]}
        carriers={[{ code: "correios", displayName: "Correios" } as Carrier]}
      />,
    );
    expect(output.indexOf("Saiu para entrega")).toBeLessThan(output.indexOf("Objeto postado"));
    expect(output).toContain("Manual");
    expect(output).toContain("Transportadora (Correios)");
    expect(output).toContain("Visível ao comprador");
    expect(output).toContain("Interno");
    expect(output).toContain("Foz do Iguaçu/PR");
    expect(output).toContain("Em trânsito");
  });

  it("explains an empty timeline", () => {
    expect(html(<ShipmentTimeline events={[]} />)).toContain("Nenhum evento registrado ainda");
  });
});

describe("ShipmentFields", () => {
  const carriers = [
    { code: "correios", displayName: "Correios", codePattern: "^[A-Z]{2}[0-9]{9}[A-Z]{2}$", codeExample: "AB123456789BR", trackingUrlTemplate: null, landingPageUrl: null, capabilities: { fetchTrackingEvents: false, webhook: false } },
    { code: "jadlog", displayName: "Jadlog", codePattern: "^[0-9]{10,14}$", codeExample: "10000000000000", trackingUrlTemplate: null, landingPageUrl: null, capabilities: { fetchTrackingEvents: false, webhook: false } },
  ] satisfies Carrier[];

  it("offers the catalog plus 'Outra' and preselects the stored carrier", () => {
    const output = html(<ShipmentFields idPrefix="x" fieldError={() => undefined} carriers={carriers} defaults={{ carrierCode: "jadlog", trackingCode: "10000000000000" }} />);
    expect(output).toContain("Correios");
    expect(output).toContain("Outra (digitar o nome)");
    expect(output).toMatch(/<option value="jadlog" selected/);
    expect(output).not.toContain("Usar mesmo assim");
  });

  it("offers the override when the typed code does not fit the carrier", () => {
    const output = html(<ShipmentFields idPrefix="x" fieldError={() => undefined} carriers={carriers} defaults={{ carrierCode: "jadlog", trackingCode: "123" }} />);
    expect(output).toContain("Usar mesmo assim");
    expect(output).toContain("10000000000000");
  });

  it("offers the override when the API flagged the code, even without a catalog", () => {
    const flagged = 'O código de rastreio não parece ser de Jadlog. Confira o código ou marque "Usar mesmo assim".';
    const output = html(<ShipmentFields idPrefix="x" fieldError={(name) => (name === "trackingCode" ? flagged : undefined)} carriers={[]} defaults={{ carrier: "Jadlog", trackingCode: "JD1" }} />);
    expect(output).toContain("Usar mesmo assim");
  });

  it("shows a free-text name for a carrier outside the catalog", () => {
    const output = html(<ShipmentFields idPrefix="x" fieldError={() => undefined} carriers={carriers} defaults={{ carrier: "Transportadora Silva" }} />);
    expect(output).toContain("Transportadora Silva");
  });
});

describe("AuditList", () => {
  const log = (over: Partial<AuditLog>): AuditLog => ({
    id: "a1",
    storeId: null,
    occurredAt: "2026-12-07T15:00:00.000Z",
    actorType: "user",
    actorId: "u1",
    actorLabel: "Ana Souza",
    action: "order.refund.succeeded",
    entityType: "order",
    entityId: U1,
    summary: "Refund of 3000 centavos",
    changes: { status: { before: "pending_payment", after: "paid" }, amountCents: { after: 3000 }, redactedFields: ["contactEmail"] },
    requestId: "req-1",
    ip: "203.0.113.9",
    userAgent: "Mozilla",
    ...over,
  });

  it("humanizes the action, links routable entities and tables before/after with redacted and truncated markers", () => {
    const output = html(<AuditList logs={[log({})]} />);
    expect(output).toContain(">Reembolso concluído<"); // the raw name only appears under "technical details"
    expect(output).toContain("Ana Souza");
    expect(output).toContain(`href="/orders/${U1}"`);
    expect(output).toContain("Aguardando pagamento");
    expect(output).toMatch(/R\$\s*30,00/);
    expect(output).toContain("<details");
    expect(output).toContain("Campos alterados (valores não registrados): E-mail de contato");
    expect(output).toContain(">Antes<");
    expect(output).toContain(">Depois<");
    expect(output).not.toContain("valor truncado");
    expect(html(<AuditList logs={[log({ changes: { description: { before: "a", after: "b", truncated: true } } })]} />)).toContain("valor truncado");
  });

  it("a create shows only 'Depois' and a delete only 'Antes'", () => {
    const created = html(<AuditList logs={[log({ action: "product.created", changes: { name: { after: "Camisa" } } })]} />);
    expect(created).toContain(">Depois<");
    expect(created).not.toContain(">Antes<");
    const deleted = html(<AuditList logs={[log({ action: "agent.deleted", changes: { name: { before: "Bia" } } })]} />);
    expect(deleted).toContain(">Antes<");
    expect(deleted).not.toContain(">Depois<");
  });

  it("only redacted fields: no table, just the note", () => {
    const output = html(<AuditList logs={[log({ changes: { redactedFields: ["notes", "shippingAddress"] } })]} />);
    expect(output).not.toContain("<table");
    expect(output).toContain("Campos alterados (valores não registrados): Observações, Endereço de entrega");
    expect(output).not.toContain("não registrou campos alterados");
  });

  it("falls back to the raw action and shows no link for unknown entities or the back-office", () => {
    const unknown = html(<AuditList logs={[log({ action: "brand.new_action", entityType: "mystery", entityId: "x", changes: null })]} />);
    expect(unknown).toContain("brand.new_action");
    expect(unknown).not.toContain("Abrir");
    expect(html(<AuditList logs={[log({})]} linkEntities={false} />)).not.toContain("Abrir");
  });

  it("adds the tenant column in cross-tenant views", () => {
    expect(html(<AuditList logs={[log({})]} tenantLabel={() => "Empresa X"} />)).toContain("Empresa X");
  });
});

describe("GmvChart", () => {
  it("renders every month's numbers as text, with proportional bars", () => {
    const output = html(<GmvChart bars={gmvBars([{ month: "2026-11", gmvCents: 50000, orders: 5 }, { month: "2026-12", gmvCents: 100000, orders: 1 }])} />);
    expect(output).toContain("nov/2026");
    expect(output).toContain("width:50%");
    expect(output).toContain("width:100%");
    expect(output).toContain("1 pedido<");
    expect(output).toContain("5 pedidos");
    expect(output).toContain("sr-only");
  });

  it("explains an empty chart", () => {
    expect(html(<GmvChart bars={[]} />)).toContain("Sem vendas nos últimos meses.");
  });
});

describe("Suspended tenant UI", () => {
  it("blocks the page, names the company, shows the reason (escaped) and date, and offers billing only to people who can open it", () => {
    const withBilling = html(<SuspendedScreen tenantName="Acme" canManageBilling />);
    expect(withBilling).toContain("está suspensa");
    expect(withBilling).toContain("Acme");
    expect(withBilling).toContain('href="/settings/billing"');
    expect(withBilling).toContain("fale com o suporte");
    expect(withBilling).not.toContain("Motivo:");
    const without = html(<SuspendedScreen tenantName="Acme" canManageBilling={false} reason="Chargebacks <b>demais</b>" suspendedAt="2026-12-07T15:00:00.000Z" />);
    expect(without).not.toContain('href="/settings/billing"');
    expect(without).toContain("Motivo:");
    expect(without).toContain("Chargebacks &lt;b&gt;demais&lt;/b&gt;");
    expect(without).not.toContain("<b>demais</b>");
    expect(without).toContain("Suspensa em:");
    expect(without).toContain("07/12/2026 12:00");
  });

  it("the billing banner is a status region that repeats the reason", () => {
    expect(html(<SuspendedBanner />)).toContain('role="status"');
    const banner = html(<SuspendedBanner reason="Inadimplência" suspendedAt="2026-12-07T15:00:00.000Z" />);
    expect(banner).toContain("Motivo: Inadimplência");
    expect(banner).toContain("07/12/2026 12:00");
  });
});
