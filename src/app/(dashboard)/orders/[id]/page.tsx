import type { Metadata } from "next";
import Link from "next/link";
import { CreditCard, PackageOpen } from "lucide-react";
import { OrderActions } from "@/components/orders/order-actions";
import { AddShipmentForm } from "@/components/orders/add-shipment-form";
import { EditOrderDialog } from "@/components/orders/edit-order-dialog";
import { OrderAddressCard } from "@/components/orders/order-address-card";
import { PaymentLinkForm } from "@/components/orders/payment-link-form";
import { RefundDialog } from "@/components/orders/refund-dialog";
import { RefundsCard } from "@/components/orders/refunds-card";
import { Stars } from "@/components/reviews/stars";
import { ShareLinkPanel } from "@/components/orders/share-link-panel";
import { ShipmentCard } from "@/components/orders/shipment-card";
import { Alert } from "@/components/ui/alert";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { carriers as carriersApi } from "@/lib/api/carriers";
import { orNotFound } from "@/lib/api/load";
import { orders } from "@/lib/api/orders";
import { reviews } from "@/lib/api/reviews";
import type { Refund, ShipmentEvent } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";
import { canAddShipment, canCancelOrder, canMarkPaid, itemAllocations, unallocatedItems } from "@/lib/domain/orders";
import { refundStateLabel, refundSummary } from "@/lib/domain/refunds";
import { CUSTOMER_KIND } from "@/lib/domain/status";
import { TEST_ORDER_BANNER, TEST_ORDER_LABEL } from "@/lib/domain/test-mode";
import { formatDate, formatDateTime, orderReference } from "@/lib/format/date";
import { formatBRL } from "@/lib/format/money";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: `Pedido #${orderReference(id)}` };
}

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  const order = await orNotFound(orders.get(tenantId, id));
  const hadMoney = order.paidAt !== null || order.refundedCents > 0;
  // The history, the carrier catalog and the timelines are extras: the page still works when one of them fails
  const [payments, refunds, carrierCatalog, timelines, review] = await Promise.all([
    orders.listPayments(tenantId, order.id),
    hadMoney ? orders.listRefunds(tenantId, order.id).catch((): Refund[] => []) : Promise.resolve<Refund[]>([]),
    carriersApi.list(tenantId).catch(() => []),
    Promise.all(order.shipments.map((shipment) => orders.listShipmentEvents(tenantId, order.id, shipment.id).catch((): ShipmentEvent[] => []))),
    reviews.forOrder(tenantId, order.id).catch(() => null),
  ]);
  const eventsByShipment = new Map(order.shipments.map((shipment, index) => [shipment.id, timelines[index] ?? []]));
  const summary = refundSummary(order, refunds);
  const refundState = refundStateLabel(order);
  const { customer, store } = order;

  const reference = orderReference(order.id);
  const allocations = itemAllocations(order);
  const pendingItems = unallocatedItems(order);
  const shipmentNumbers = new Map(order.shipments.map((shipment, index) => [shipment.id, index + 1]));
  const activeShipments = order.shipments.filter((shipment) => shipment.status !== "cancelled");
  const delivered = activeShipments.filter((shipment) => shipment.status === "delivered").length;

  const canWriteOrder = session.can("orders:write");
  const canShip = session.can("shipments:write");
  const canRefund = session.can("orders:refund") && order.paidAt !== null;
  const latestPending = payments.find((payment) => payment.status === "pending" && payment.checkoutUrl);

  return (
    <>
      <PageHeader
        title={`Pedido #${reference}`}
        back={{ href: "/orders", label: "Pedidos" }}
        meta={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="order" status={order.status} />
            {order.isTest ? <Badge tone="warning">{TEST_ORDER_LABEL}</Badge> : null}
            {refundState !== "none" ? <StatusBadge kind="payment" status={refundState === "full" ? "refunded" : "partially_refunded"} /> : null}
          </span>
        }
        description={`Criado em ${formatDateTime(order.createdAt)}${order.paidAt ? ` · Pago em ${formatDateTime(order.paidAt)}` : ""}`}
        actions={
          canWriteOrder || canRefund ? (
            <>
              {canWriteOrder ? <OrderActions orderId={order.id} reference={reference} canMarkPaid={canMarkPaid(order)} canCancel={canCancelOrder(order)} /> : null}
              {canRefund ? <RefundDialog orderId={order.id} reference={reference} remainingCents={summary.remainingCents} isTest={order.isTest} /> : null}
            </>
          ) : null
        }
      />
      {order.isTest ? (
        <Alert tone="warning" title={TEST_ORDER_BANNER} className="mb-6">
          A loja estava em modo de teste quando este pedido foi feito: nenhum dinheiro real foi cobrado, ele não conta na receita nem na taxa da plataforma e os reembolsos vão para o sandbox.
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_21rem]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Itens</CardTitle>
              <span className="text-sm text-muted-foreground">
                {order.items.length} {order.items.length === 1 ? "item" : "itens"}
              </span>
            </CardHeader>
            <Table>
              <caption className="sr-only">Itens do pedido e quantidades já incluídas em envios</caption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Qtd.</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Unitário</TableHead>
                  <TableHead className="text-right">Subtotal</TableHead>
                  <TableHead>Em envios</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allocations.map(({ item, allocated, remaining }) => (
                  <TableRow key={item.id}>
                    <TableCell className="max-w-64">
                      <span className="block truncate font-medium">{item.description}</span>
                      {item.productId ? (
                        <Link href={`/products/${item.productId}`} className="text-xs text-primary hover:underline">
                          Ver produto
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">Item avulso</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatBRL(item.unitPriceCents)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatBRL(item.unitPriceCents * item.quantity)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1">
                        {activeShipments
                          .flatMap((shipment) => shipment.items.filter((line) => line.orderItemId === item.id).map((line) => ({ shipment, quantity: line.quantity })))
                          .map(({ shipment, quantity }) => (
                            <a key={shipment.id} href={`#envio-${shipment.id}`}>
                              <Badge tone="info">
                                Envio {shipmentNumbers.get(shipment.id)} · {quantity}
                              </Badge>
                            </a>
                          ))}
                        {remaining > 0 ? <Badge tone={allocated === 0 ? "warning" : "neutral"}>{allocated === 0 ? "Sem envio" : `Faltam ${remaining}`}</Badge> : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="space-y-1 border-t border-border px-5 py-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="text-lg font-semibold tabular-nums">{formatBRL(order.totalCents)}</span>
              </div>
              {summary.refundedCents > 0 ? (
                <>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Reembolsado</span>
                    <span className="tabular-nums text-destructive">− {formatBRL(summary.refundedCents)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm font-medium">
                    <span>Líquido</span>
                    <span className="tabular-nums">{formatBRL(summary.netCents)}</span>
                  </div>
                </>
              ) : null}
            </div>
          </Card>

          <section aria-labelledby="envios-titulo" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="envios-titulo" className="text-lg font-semibold">
                  Envios
                </h2>
                <p className="text-sm text-muted-foreground">
                  {activeShipments.length === 0
                    ? "Nenhum envio criado."
                    : `${activeShipments.length} ${activeShipments.length === 1 ? "envio" : "envios"} · ${delivered} entregue${delivered === 1 ? "" : "s"}`}
                  {order.shipments.length > activeShipments.length ? ` · ${order.shipments.length - activeShipments.length} cancelado(s)` : ""}
                </p>
              </div>
              {canShip && canAddShipment(order) ? (
                <AddShipmentForm
                  key={order.shipments.length}
                  orderId={order.id}
                  shipmentNumber={order.shipments.length + 1}
                  address={order.shippingAddress}
                  defaultContactName={order.shippingAddress?.recipientName ?? null}
                  carriers={carrierCatalog}
                  items={pendingItems.map(({ item, remaining }) => ({ id: item.id, description: item.description, remaining }))}
                />
              ) : null}
            </div>

            <p className="text-xs text-muted-foreground">
              A integração com as transportadoras é manual: o status, o código de rastreio e os eventos são registrados por você. O painel não consulta a transportadora nem recebe atualizações automáticas.
            </p>

            {order.status === "pending_payment" ? (
              <Alert tone="info" title="Aguardando pagamento">
                Os envios podem ser criados depois que o pedido estiver pago. Envie o link de pagamento ou marque como pago.
              </Alert>
            ) : null}
            {order.status === "cancelled" ? <Alert tone="warning" title="Pedido cancelado">Não é possível criar nem alterar envios.</Alert> : null}
            {(order.status === "paid" || order.status === "in_fulfillment") && pendingItems.length > 0 && order.shipments.length > 0 ? (
              <Alert tone="warning" title="Ainda há itens sem envio">
                {pendingItems.map(({ item, remaining }) => `${remaining}× ${item.description}`).join(", ")}
              </Alert>
            ) : null}

            {order.shipments.length === 0 && order.status !== "pending_payment" && order.status !== "cancelled" ? (
              <Card>
                <EmptyState icon={<PackageOpen aria-hidden="true" />} title="Nenhum envio ainda" description="Um pedido pode ser dividido em vários envios, cada um com sua transportadora e código de rastreio." />
              </Card>
            ) : null}

            {order.shipments.map((shipment) => (
              <ShipmentCard
                key={shipment.id}
                order={order}
                shipment={shipment}
                number={shipmentNumbers.get(shipment.id) ?? 0}
                canEdit={canShip}
                canAddEvent={canWriteOrder}
                carriers={carrierCatalog}
                events={eventsByShipment.get(shipment.id) ?? []}
              />
            ))}
          </section>

          {order.notes ? (
            <Card>
              <CardHeader>
                <CardTitle>Observações</CardTitle>
                {canWriteOrder ? (
                  <EditOrderDialog
                    orderId={order.id}
                    address={order.shippingAddress}
                    notes={order.notes}
                    customerName={customer?.name ?? null}
                    editable={order.status !== "cancelled" && order.status !== "completed"}
                  />
                ) : null}
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm">{order.notes}</p>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <aside className="space-y-6" aria-label="Detalhes do pedido">
          <Card>
            <CardHeader>
              <CardTitle>Cliente</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {customer ? (
                <>
                  <Link href={`/customers/${customer.id}`} className="font-medium text-primary hover:underline">
                    {customer.name}
                  </Link>
                  <p>
                    <Badge tone={customer.kind === "wholesale" ? "info" : "neutral"}>{CUSTOMER_KIND[customer.kind]}</Badge>
                  </p>
                  {customer.email ? <p className="break-all text-muted-foreground">{customer.email}</p> : null}
                  {customer.phone ? <p className="text-muted-foreground">{customer.phone}</p> : null}
                </>
              ) : (
                <p className="text-muted-foreground">Cliente indisponível.</p>
              )}
            </CardContent>
          </Card>

          <OrderAddressCard
            orderId={order.id}
            address={order.shippingAddress}
            notes={order.notes}
            customerName={customer?.name ?? null}
            canWrite={canWriteOrder}
            open={order.status !== "cancelled" && order.status !== "completed"}
          />

          <Card>
            <CardHeader>
              <CardTitle>Loja</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {store ? (
                <>
                  <Link href={`/stores/${store.id}`} className="font-medium text-primary hover:underline">
                    {store.name}
                  </Link>
                  <p className="text-muted-foreground">/{store.slug}</p>
                </>
              ) : (
                <p className="text-muted-foreground">Loja indisponível.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pagamento</CardTitle>
              <Badge tone="neutral">Pagar.me</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              {payments.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CreditCard aria-hidden="true" className="size-4" />
                  Nenhuma tentativa de pagamento registrada.
                </p>
              ) : (
                <ul className="space-y-2">
                  {payments.map((payment) => (
                    <li key={payment.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                      <div>
                        <p className="font-medium tabular-nums">{formatBRL(payment.amountCents)}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(payment.createdAt)}</p>
                      </div>
                      <StatusBadge kind="payment" status={payment.status} />
                    </li>
                  ))}
                </ul>
              )}
              {canWriteOrder && order.status === "pending_payment" ? <PaymentLinkForm orderId={order.id} existingUrl={latestPending?.checkoutUrl ?? null} /> : null}
              {order.status === "pending_payment" && !canWriteOrder ? <p className="text-xs text-muted-foreground">Apenas quem gerencia pedidos pode gerar o link de pagamento.</p> : null}
            </CardContent>
          </Card>

          {hadMoney ? <RefundsCard summary={summary} refunds={refunds} /> : null}

          {canWriteOrder ? (
            <Card>
              <CardHeader>
                <CardTitle>Acompanhamento do cliente</CardTitle>
              </CardHeader>
              <CardContent>
                <ShareLinkPanel orderId={order.id} />
              </CardContent>
            </Card>
          ) : null}
          {review || delivered > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Avaliação do cliente</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {review ? (
                  <>
                    <p className="flex items-center gap-2">
                      <Stars rating={review.rating} />
                      <time dateTime={review.updatedAt} className="text-xs text-muted-foreground">
                        {formatDateTime(review.updatedAt)}
                      </time>
                    </p>
                    {review.comment ? <p className="whitespace-pre-wrap">{review.comment}</p> : <p className="text-muted-foreground">Sem comentário.</p>}
                  </>
                ) : (
                  <p className="text-muted-foreground">O cliente ainda não avaliou este pedido. A loja pede a avaliação um dia depois da entrega, se isso estiver ligado nas configurações da loja.</p>
                )}
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </>
  );
}
