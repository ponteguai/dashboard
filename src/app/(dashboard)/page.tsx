import type { Metadata } from "next";
import Link from "next/link";
import { CircleDollarSign, MessagesSquare, PackageCheck, Plus, ShoppingBag, Truck, Users } from "lucide-react";
import { OrdersTable } from "@/components/orders/orders-table";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/badge";
import { getDashboardSummary } from "@/lib/api/summary";
import { orders } from "@/lib/api/orders";
import { getSession } from "@/lib/auth/session";
import { ORDER_STATUSES } from "@/lib/domain/status";
import { testOrdersNote } from "@/lib/domain/test-mode";
import { formatBRL, percentChange } from "@/lib/format/money";

export const metadata: Metadata = { title: "Início" };

export default async function HomePage() {
  const session = await getSession();
  const tenantId = session.tenant.tenantId;
  const [summary, recentPage] = await Promise.all([getDashboardSummary(tenantId), orders.list(tenantId, { limit: 8 })]);
  const recent = recentPage.items;

  const { revenue } = summary;
  const testOrders = summary.orders.testOrders;
  const delta = percentChange(revenue.monthCents, revenue.previousMonthCents);

  return (
    <>
      <PageHeader
        title="Início"
        description={`Resumo de ${session.tenant.tenantName}`}
        actions={
          session.can("orders:write") ? (
            <Link href="/orders/new" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              Novo pedido
            </Link>
          ) : null
        }
      />

      <section aria-label="Receita" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Receita hoje" value={formatBRL(revenue.todayCents)} icon={<CircleDollarSign aria-hidden="true" />} hint="Pedidos reais pagos hoje" />
        <StatCard
          label="Receita do mês"
          value={formatBRL(revenue.monthCents)}
          icon={<CircleDollarSign aria-hidden="true" />}
          delta={delta}
          hint={`Mês anterior: ${formatBRL(revenue.previousMonthCents)}`}
        />
        <StatCard
          label="Aguardando envio"
          value={summary.orders.awaitingShipment}
          icon={<Truck aria-hidden="true" />}
          href="/orders?status=paid&test=exclude"
          hint="Pedidos reais pagos com itens a enviar"
        />
      </section>
      {testOrders > 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          <Link href="/orders?test=only" className="underline hover:text-foreground">
            {testOrdersNote(testOrders)}
          </Link>{" "}
          na receita nem nos pedidos por status.
        </p>
      ) : null}

      <section aria-label="Atenção" className="mt-4 grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Pedidos sob consulta pendentes"
          value={summary.pendingOrderRequests}
          icon={<ShoppingBag aria-hidden="true" />}
          href="/order-requests"
          hint="Propostos pelos agentes, aguardando preço e aprovação"
        />
        <StatCard
          label="Conversas com a equipe"
          value={summary.conversationsWithStaff}
          icon={<MessagesSquare aria-hidden="true" />}
          href="/conversations?status=human"
          hint="O agente passou para atendimento humano"
        />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader>
            <CardTitle>Pedidos recentes</CardTitle>
            <Link href="/orders" className="text-sm font-medium text-primary hover:underline">
              Ver todos
            </Link>
          </CardHeader>
          <OrdersTable
            orders={recent}
            empty={<EmptyState icon={<PackageCheck aria-hidden="true" />} title="Nenhum pedido ainda" description="Os pedidos criados aqui ou pelas lojas aparecem nesta lista." />}
          />
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Pedidos por status</CardTitle>
              <span className="text-xs text-muted-foreground">Só pedidos reais</span>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {ORDER_STATUSES.map((status) => (
                  <li key={status}>
                    <Link href={`/orders?status=${status}&test=exclude`} className="flex items-center justify-between rounded-md px-1 py-1 hover:bg-secondary">
                      <StatusBadge kind="order" status={status} />
                      <span className="text-sm font-semibold tabular-nums">{summary.orders.byStatus[status] ?? 0}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Ações rápidas</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {session.can("orders:write") ? (
                <Link href="/orders/new" className={buttonVariants({ variant: "outline", className: "justify-start" })}>
                  <ShoppingBag aria-hidden="true" /> Novo pedido
                </Link>
              ) : null}
              {session.can("catalog:write") ? (
                <Link href="/products/new" className={buttonVariants({ variant: "outline", className: "justify-start" })}>
                  <Plus aria-hidden="true" /> Novo produto
                </Link>
              ) : null}
              {session.can("customers:write") ? (
                <Link href="/customers/new" className={buttonVariants({ variant: "outline", className: "justify-start" })}>
                  <Users aria-hidden="true" /> Novo cliente
                </Link>
              ) : null}
              {session.can("stores:manage") ? (
                <Link href="/stores" className={buttonVariants({ variant: "outline", className: "justify-start" })}>
                  <Plus aria-hidden="true" /> Nova loja
                </Link>
              ) : null}
              {!session.can("orders:write") && !session.can("catalog:write") && !session.can("customers:write") && !session.can("stores:manage") ? (
                <p className="text-sm text-muted-foreground">Seu perfil tem acesso de consulta e envios.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
