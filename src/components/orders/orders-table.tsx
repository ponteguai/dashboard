import Link from "next/link";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { TEST_ORDER_LABEL } from "@/lib/domain/test-mode";
import { formatBRL } from "@/lib/format/money";
import { formatDate, formatDateTime, orderReference } from "@/lib/format/date";
import type { OrderSummary } from "@/lib/api/types";

/** Orders list used by `/orders`, the home page and a customer's page. */
export function OrdersTable({ orders, showCustomer = true, empty }: { orders: OrderSummary[]; showCustomer?: boolean; empty?: React.ReactNode }) {
  const columns: Column<OrderSummary>[] = [
    {
      key: "reference",
      header: "Pedido",
      cell: (order) => (
        <Link href={`/orders/${order.id}`} className="font-mono text-sm font-medium text-primary hover:underline">
          #{orderReference(order.id)}
        </Link>
      ),
    },
    ...(showCustomer
      ? [
          {
            key: "customer",
            header: "Cliente",
            cell: (order: OrderSummary) => (
              <Link href={`/customers/${order.customerId}`} className="hover:underline">
                {order.customerName}
              </Link>
            ),
          } satisfies Column<OrderSummary>,
        ]
      : []),
    { key: "store", header: "Loja", hideOnMobile: true, cell: (order) => order.storeName },
    {
      key: "status",
      header: "Status",
      cell: (order) => (
        <span className="flex flex-wrap items-center gap-1">
          <StatusBadge kind="order" status={order.status} />
          {order.isTest ? <Badge tone="warning">{TEST_ORDER_LABEL}</Badge> : null}
          {order.refundedCents ? <StatusBadge kind="payment" status={order.refundedCents >= order.totalCents ? "refunded" : "partially_refunded"} /> : null}
        </span>
      ),
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      cell: (order) => (
        <span className="font-medium">
          {formatBRL(order.totalCents)}
          {order.refundedCents ? <span className="block text-xs font-normal text-muted-foreground">líquido {formatBRL(order.totalCents - order.refundedCents)}</span> : null}
        </span>
      ),
    },
    { key: "paid", header: "Pago em", hideOnMobile: true, cell: (order) => formatDate(order.paidAt) },
    { key: "created", header: "Criado em", hideOnMobile: true, cell: (order) => <span className="whitespace-nowrap">{formatDateTime(order.createdAt)}</span> },
  ];

  return <DataTable caption="Pedidos" columns={columns} rows={orders} rowKey={(order) => order.id} empty={empty} />;
}
