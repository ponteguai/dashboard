import type { Metadata } from "next";
import Link from "next/link";
import { PackageSearch, Plus } from "lucide-react";
import { CustomerForm } from "@/components/customers/customer-form";
import { OrdersTable } from "@/components/orders/orders-table";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { customers } from "@/lib/api/customers";
import { orNotFound } from "@/lib/api/load";
import { orders } from "@/lib/api/orders";
import { getSession } from "@/lib/auth/session";
import { CUSTOMER_KIND } from "@/lib/domain/status";

export const metadata: Metadata = { title: "Cliente" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const tenantId = session.tenant.tenantId;

  const customer = await orNotFound(customers.get(tenantId, id));
  const customerOrdersPage = await orders.list(tenantId, { customerId: customer.id, limit: 50 });
  const customerOrders = customerOrdersPage.items;
  const totalOrders = customerOrdersPage.total ?? customerOrders.length;

  return (
    <>
      <PageHeader
        title={customer.name}
        back={{ href: "/customers", label: "Clientes" }}
        meta={<Badge tone={customer.kind === "wholesale" ? "info" : "neutral"}>{CUSTOMER_KIND[customer.kind]}</Badge>}
        actions={
          session.can("orders:write") ? (
            <Link href="/orders/new" className={buttonVariants({ variant: "outline" })}>
              <Plus aria-hidden="true" />
              Novo pedido
            </Link>
          ) : null
        }
      />
      <div className="space-y-6">
        <CustomerForm key={JSON.stringify(customer)} customer={customer} readOnly={!session.can("customers:write")} />
        <Card>
          <CardHeader>
            <CardTitle>{totalOrders > 0 ? `Pedidos do cliente (${totalOrders})` : "Pedidos do cliente"}</CardTitle>
            <Link href={`/orders?customerId=${customer.id}`} className="text-sm font-medium text-primary hover:underline">
              {totalOrders > customerOrders.length ? `Ver todos os ${totalOrders} pedidos` : "Ver na lista de pedidos"}
            </Link>
          </CardHeader>
          <OrdersTable
            orders={customerOrders}
            showCustomer={false}
            empty={<EmptyState icon={<PackageSearch aria-hidden="true" />} title="Nenhum pedido deste cliente" description="Os pedidos criados para este cliente aparecem aqui." />}
          />
        </Card>
      </div>
    </>
  );
}
